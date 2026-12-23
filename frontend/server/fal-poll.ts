import { resolveFalJobQueue } from '@/server/fal-job-queue';
import { PRIVATE_FAL_OUTPUT_ENGINES } from './owned-private-video-output';
import { isHappyWanEngineId } from '@/lib/happywan';
import { PRIVATE_FAL_DELIVERY_LEASE_MS } from '@/server/private-fal-video-delivery';
import { claimGenerationPoll } from '@/server/generation-poll-state';
import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { reconcileFinishingJobs } from '@/server/tools/finishing-poll';
import { refreshCreatorOperations } from '@/server/tools/creator-operations';
import { reconcileSubtitleOperations } from '@/server/subtitles/reconciliation';
import { resolveFalModelId } from '@/lib/fal-catalog';
import { getFalClient } from '@/lib/fal-client';
import { linkFalJob } from '@/server/admin-job-tools';
import { updateJobFromFalWebhook } from '@/server/fal-webhook-handler';
import { backfillCompletedMcpJobOutputs } from '@/server/media-library/mcp-output-assets';
import { toFalFailureMessage } from '@/server/user-facing-failure-messages';
import { getFalPollTiming } from '@/server/fal-poll-timing';
import { reconcileStaleFalProvisionals } from '@/server/fal-stale-provisionals';
import { getKnownGenerationFailureMessage } from '@/lib/generation-failure-messages';
import { extractFalErrorMessage, extractFalFailureCode, falQueueFailure, type FalFailureCode } from '@/server/fal-webhook-errors';
import { readHappyWanFalQueueTimeout } from '@/server/fal-webhook-status';
import { sanitizeProviderMediaDiagnostics } from '@/server/provider-media-diagnostics';

type FalPendingJob = {
  job_id: string;
  surface: string | null;
  engine_id: string;
  provider_job_id: string;
  status: string;
  updated_at: string;
  created_at: string;
};

const POLL_BASE_DELAYS_MS = [5_000, 15_000, 30_000];
const POLL_INITIAL_DELAY_MS = 5_000;
const FAILURE_STATES = new Set(['FAILED', 'FAIL', 'ERROR', 'ERRORED', 'CANCELLED', 'CANCELED']);
const COMPLETED_STATES = new Set(['COMPLETED', 'FINISHED', 'SUCCESS', 'SUCCEEDED', 'OK']);
const PRIVATE_VIDEO_DELIVERY = `(
  visibility IS NOT DISTINCT FROM 'private' AND COALESCE(engine_id = ANY($1::text[]), false)
  AND jsonb_typeof(settings_snapshot->'providerVideoCopy') IS NOT DISTINCT FROM 'object'
)`;

const defaults = { claimGenerationPoll, query, getFalClient, linkFalJob, updateJobFromFalWebhook, backfillCompletedMcpJobOutputs, reconcileFinishingJobs, refreshCreatorOperations, reconcileSubtitleOperations, reconcileStaleFalProvisionals };

export async function runFalPoll(dependencies: Partial<typeof defaults> = {}, { privateDeliveryOnly = false } = {}) {
  const { claimGenerationPoll, query, getFalClient, linkFalJob, updateJobFromFalWebhook, backfillCompletedMcpJobOutputs, reconcileFinishingJobs, refreshCreatorOperations, reconcileSubtitleOperations, reconcileStaleFalProvisionals } = { ...defaults, ...dependencies };
  const rows = await query<FalPendingJob>(
    `SELECT job_id, surface, engine_id, provider_job_id, status, updated_at, created_at
	     FROM app_jobs
	     WHERE provider_job_id IS NOT NULL
	       AND COALESCE(provider, 'fal') = 'fal'
	       AND engine_id IS DISTINCT FROM 'toolbox-finishing'
         AND engine_id IS DISTINCT FROM 'toolbox-subtitles'
          AND engine_id IS DISTINCT FROM 'toolbox-lip-sync'
          AND engine_id IS DISTINCT FROM 'toolbox-motion-control'
          AND engine_id IS DISTINCT FROM 'toolbox-focus-fix'
	       AND status IN ('pending', 'queued', 'running', 'processing', 'in_progress')
         ${privateDeliveryOnly
           ? `AND ${PRIVATE_VIDEO_DELIVERY}
              AND CASE WHEN pg_input_is_valid(settings_snapshot#>>'{providerVideoCopy,nextRetryAt}', 'timestamp with time zone')
                THEN (settings_snapshot#>>'{providerVideoCopy,nextRetryAt}')::timestamptz <= NOW() ELSE TRUE END
              AND NOT EXISTS (SELECT 1 FROM generation_poll_state g WHERE g.job_id = app_jobs.job_id AND g.lease_until >= NOW())`
           : `AND NOT ${PRIVATE_VIDEO_DELIVERY}`}
     ORDER BY updated_at ASC
     LIMIT ${privateDeliveryOnly ? 1 : 10}`,
    [PRIVATE_FAL_OUTPUT_ENGINES]
  );
  if (privateDeliveryOnly && !rows.length) return NextResponse.json({ ok: true, checked: 0, updates: 0 });

  const falClient = getFalClient();
  let updates = 0;

  for (const job of rows) {
    if (job.surface === 'audio' || job.engine_id === 'toolbox-finishing' || job.engine_id === 'toolbox-subtitles' || job.engine_id === 'toolbox-lip-sync' || job.engine_id === 'toolbox-motion-control' || job.engine_id === 'toolbox-focus-fix' || job.engine_id.startsWith('audio-')) {
      continue;
    }

    type MarkFailedOptions = {
      autoRefundEligible?: boolean;
      failureOrigin?: 'provider_terminal' | 'poll_internal';
      expectedEngineId?: string;
      failureCode?: FalFailureCode | null;
    };

    const recordPollEvent = async (status: string, payload: Record<string, unknown>, engineId?: string | null) => {
      if (!job.provider_job_id) return;
      try {
        await query(
          `INSERT INTO fal_queue_log (job_id, provider, provider_job_id, engine_id, status, payload)
           VALUES ($1,$2,$3,$4,$5,$6::jsonb)`,
          [
            job.job_id,
            'fal',
            job.provider_job_id,
            engineId ?? job.engine_id ?? 'fal-unknown',
            status,
            JSON.stringify(sanitizeProviderMediaDiagnostics({
              at: new Date().toISOString(),
              ...payload,
            })),
          ]
        );
      } catch (logError) {
        console.warn('[fal-poll] failed to record poll event', { jobId: job.job_id, status }, sanitizeProviderMediaDiagnostics(logError));
      }
    };

    const markJobFailed = async (reason: string, options: MarkFailedOptions = {}) => {
      const autoRefundEligible = options.autoRefundEligible === true;
      const userMessage = getKnownGenerationFailureMessage({ failureCode: options.failureCode }) ?? toFalFailureMessage(reason, job.engine_id);
      const diagnostic = options.failureCode || isHappyWanEngineId(job.engine_id) ? userMessage : reason;
      console.warn('[fal-poll] marking job as failed', {
        at: new Date().toISOString(),
        jobId: job.job_id,
        providerJobId: job.provider_job_id,
        reason: options.failureCode ?? sanitizeProviderMediaDiagnostics(diagnostic),
        autoRefundEligible,
        failureOrigin: options.failureOrigin ?? 'poll_internal',
      });
      await recordPollEvent('poll:failed', { reason: diagnostic });
      try {
        await updateJobFromFalWebhook({
          request_id: job.provider_job_id,
          status: 'failed',
          response: { error: userMessage, status: 'failed' } as unknown,
          result: { error: userMessage, status: 'failed' } as unknown,
          auto_refund_eligible: autoRefundEligible,
          failure_origin: options.failureOrigin ?? 'poll_internal',
        }, undefined, options.expectedEngineId ? { jobId: job.job_id, engineId: options.expectedEngineId } : undefined,
        { failureCode: options.failureCode });
      } catch (updateError) {
        // Settlement rolled back: keep the job active so the next poll can retry it.
        if (autoRefundEligible) throw updateError;
        console.warn('[fal-poll] webhook update failed, falling back to DB update', job.job_id, sanitizeProviderMediaDiagnostics(updateError));
        try {
          await query(
            `UPDATE app_jobs SET status = 'failed', progress = LEAST(progress, 1), message = $1
             WHERE job_id = $2 AND status IN ('pending','queued','running','processing','in_progress')`,
            [userMessage, job.job_id]
          );
        } catch (writeError) {
          console.warn('[fal-poll] db update failed', job.job_id, sanitizeProviderMediaDiagnostics(writeError));
        }
      }
      updates += 1;
    };

    const pollClaim = await claimGenerationPoll(job.job_id, query,
      privateDeliveryOnly ? { leaseDurationMs: PRIVATE_FAL_DELIVERY_LEASE_MS } : undefined);
    if (!pollClaim) continue;
    try {
      const now = Date.now();
      const updatedAtMs = Date.parse(job.updated_at);
      if (Number.isFinite(updatedAtMs) && now - updatedAtMs < POLL_INITIAL_DELAY_MS) {
        continue;
      }

      const { ageMs, timedOut, beyondTimeoutGrace, graceMs } = getFalPollTiming(job.engine_id, job.created_at, now);

      const pollHistory = await query<{ attempts: number; last_attempt_at: string | null }>(
        `SELECT COUNT(*)::int AS attempts, MAX(created_at) AS last_attempt_at
         FROM fal_queue_log
         WHERE provider_job_id = $1
           AND status LIKE 'poll:%'`,
        [job.provider_job_id]
      );
      const previousAttempts = pollHistory[0]?.attempts ?? 0;
      const pollAttempt = previousAttempts + 1;
      const lastAttemptAtMs = pollHistory[0]?.last_attempt_at ? Date.parse(pollHistory[0].last_attempt_at) : null;
      const backoffMs =
        POLL_BASE_DELAYS_MS[Math.min(previousAttempts, POLL_BASE_DELAYS_MS.length - 1)] ??
        POLL_BASE_DELAYS_MS[POLL_BASE_DELAYS_MS.length - 1];

      if (lastAttemptAtMs && now - lastAttemptAtMs < backoffMs) {
        continue;
      }
      // Every attempted row moves behind other pending jobs, including grace/unknown paths.
      await query(`UPDATE app_jobs SET updated_at = NOW() WHERE job_id = $1 AND status IN ('pending','queued','running','processing','in_progress')`, [job.job_id]);

      let engineIdForLookup = job.engine_id;
      const deferPoll = async (reason: string) => {
        await recordPollEvent('poll:deferred', { reason, ageMs, beyondTimeoutGrace });
        // Rotate the bounded cron batch even when a provider is unavailable.
        await query(`UPDATE app_jobs SET updated_at = NOW() WHERE job_id = $1 AND status IN ('pending','queued','running','processing','in_progress')`, [job.job_id]);
      };

      if (!engineIdForLookup || engineIdForLookup === 'fal-unknown') {
        const logRows = await query<{ engine_id: string | null }>(
          `SELECT engine_id
             FROM fal_queue_log
            WHERE provider_job_id = $1
            ORDER BY created_at DESC
            LIMIT 1`,
          [job.provider_job_id]
        );
        if (logRows[0]?.engine_id) {
          engineIdForLookup = logRows[0].engine_id;
        } else {
          const altRows = await query<{ engine_id: string | null }>(
            `SELECT engine_id
               FROM app_jobs
              WHERE provider_job_id = $1
                AND engine_id IS NOT NULL
                AND engine_id <> 'fal-unknown'
              ORDER BY updated_at DESC
              LIMIT 1`,
            [job.provider_job_id]
          );
          if (altRows[0]?.engine_id) {
            engineIdForLookup = altRows[0].engine_id;
          }
        }
      }

      if (!engineIdForLookup || engineIdForLookup === 'fal-unknown') {
        if (timedOut && !beyondTimeoutGrace) {
          await recordPollEvent(
            'poll:timeout-grace',
            {
              reason: 'Unable to determine render engine during timeout grace window.',
              ageMs,
              graceMs,
            },
            engineIdForLookup
          );
          continue;
        }
        await deferPoll('Unable to determine render engine for this job.');
        continue;
      }

      const falModel = (await resolveFalModelId(engineIdForLookup)) ?? engineIdForLookup;
      const signal = privateDeliveryOnly ? AbortSignal.timeout(20_000) : undefined;
      const queue = await resolveFalJobQueue({jobId:job.job_id,engineId:engineIdForLookup,
        requestId:job.provider_job_id,legacyModel:falModel},{client:falClient,queryFn:query,signal});
      const statusInfo = (await queue.status()
        .catch((error: unknown) => {
          console.warn('[fal-poll] fal status fetch failed', job.job_id, sanitizeProviderMediaDiagnostics(error));
          return null;
        })) as Record<string, unknown> | null;
      if (statusInfo) await pollClaim.checked();
      await recordPollEvent(
        'poll:status',
        {
          attempt: pollAttempt,
          status: statusInfo?.status ?? null,
        },
        engineIdForLookup
      );

      if (!statusInfo) {
        if (timedOut && !beyondTimeoutGrace) {
          await recordPollEvent(
            'poll:timeout-grace',
            {
              reason: 'Render status temporarily unavailable during timeout grace window.',
              ageMs,
              graceMs,
            },
            engineIdForLookup
          );
          continue;
        }
        if (timedOut && beyondTimeoutGrace) {
          await deferPoll('Render status remained unavailable after timeout grace period.');
          continue;
        }
        await deferPoll('Render status unavailable.');
        continue;
      }

      const rawState =
        (typeof statusInfo.status === 'string' && (statusInfo.status as string)) ||
        (typeof (statusInfo as Record<string, unknown>).state === 'string' &&
          ((statusInfo as Record<string, unknown>).state as string)) ||
        undefined;
      const state = rawState ? rawState.toUpperCase() : undefined;
      const statusRecord = statusInfo as Record<string, unknown>;
      const providerError =
        (typeof statusRecord.error === 'string' && (statusRecord.error as string)) ||
        (typeof statusRecord.error_message === 'string' && (statusRecord.error_message as string)) ||
        undefined;

      const confirmedTimeout = readHappyWanFalQueueTimeout(engineIdForLookup, job.provider_job_id, statusInfo);
      if (confirmedTimeout || (state && FAILURE_STATES.has(state))) {
        await markJobFailed(confirmedTimeout?.response.error ?? providerError ?? 'The render failed before producing a usable output.', {
          autoRefundEligible: true,
          failureOrigin: 'provider_terminal',
          expectedEngineId: confirmedTimeout ? engineIdForLookup : undefined,
          failureCode: confirmedTimeout ? null : falQueueFailure(statusRecord, job.provider_job_id).failureCode,
        });
        continue;
      }

      if (state && !COMPLETED_STATES.has(state)) {
        if (timedOut && beyondTimeoutGrace) {
          await deferPoll('Render still processing beyond the expected window.');
          continue;
        }
        await updateJobFromFalWebhook({
          request_id: job.provider_job_id,
          status: state,
          data: statusInfo as unknown,
        });
        if (timedOut) {
          await recordPollEvent(
            'poll:timeout-grace',
            {
              reason: 'Render still processing during timeout grace window.',
              falStatus: state,
              ageMs,
              graceMs,
            },
            engineIdForLookup
          );
        }
        updates += 1;
        continue;
      }

      let result: Awaited<ReturnType<typeof queue.result>>;
      try {
        result = await queue.result();
      } catch (error) {
        const failure = error as { status?: number; body?: { detail?: unknown } } | null;
        // COMPLETED is the queue state, not proof of successful inference. A
        // structured 422 result is a terminal input rejection, unlike a read error.
        const reason = state && COMPLETED_STATES.has(state) && failure?.status === 422 && failure.body?.detail
          ? extractFalErrorMessage({ error: failure.body }) : null;
        if (!reason) throw error;
        await markJobFailed(reason, {
          autoRefundEligible: true, failureOrigin: 'provider_terminal', failureCode: extractFalFailureCode(failure?.body) ?? falQueueFailure(statusRecord, job.provider_job_id).failureCode,
        });
        continue;
      }
      if (!result && !(privateDeliveryOnly && state && COMPLETED_STATES.has(state))) {
        if (timedOut && !beyondTimeoutGrace) {
          await recordPollEvent(
            'poll:timeout-grace',
            {
              reason: 'Render result not ready during timeout grace window.',
              falStatus: state ?? null,
              ageMs,
              graceMs,
            },
            engineIdForLookup
          );
          continue;
        }
        if (timedOut && beyondTimeoutGrace) {
          await deferPoll(providerError ?? 'Render returned no result after timeout grace period.');
          continue;
        }
        await deferPoll(providerError ?? 'Render returned no result for this job.');
        continue;
      }
      await recordPollEvent(
        'poll:result',
        {
          attempt: pollAttempt,
          status: result && typeof result === 'object' && 'status' in result ? (result as { status?: string }).status ?? null : null,
          hasResult: true,
        },
        engineIdForLookup
      );
      const queueStatus =
        result && typeof result === 'object' && 'status' in result
          ? ((result as { status?: string | null }).status ?? null)
          : state ?? null;
      await updateJobFromFalWebhook({
        request_id: job.provider_job_id,
        status: 'completed',
        result: result as unknown,
      }, undefined, undefined, privateDeliveryOnly ? { privateDeliveryJob: { jobId: job.job_id, engineId: job.engine_id } } : undefined);
      console.info('[fal-poll] provider result processed', {
        at: new Date().toISOString(),
        jobId: job.job_id,
        providerJobId: job.provider_job_id,
        status: queueStatus ?? null,
        privateDelivery: privateDeliveryOnly,
      });
      updates += 1;
    } catch (error) {
      console.warn('[fal-poll] failed to sync job', job.job_id, sanitizeProviderMediaDiagnostics(error));
      await recordPollEvent('poll:deferred', { reason: 'Render sync failed.' });
      await query(`UPDATE app_jobs SET updated_at = NOW() WHERE job_id = $1 AND status IN ('pending','queued','running','processing','in_progress')`, [job.job_id]);
    } finally {
      await pollClaim.release();
    }
  }

  if (privateDeliveryOnly) return NextResponse.json({ ok: true, checked: rows.length, updates });

  let durableRecoveries = 0;
  let durableRecoveryFailures = 0;
  const recoverableCompletedJobs = await query<{ job_id: string }>(
    `SELECT job_id
       FROM app_jobs
      WHERE provider_job_id IS NOT NULL
        AND COALESCE(provider, 'fal') = 'fal'
        AND engine_id IS DISTINCT FROM 'toolbox-finishing'
         AND engine_id IS DISTINCT FROM 'toolbox-subtitles'
          AND engine_id IS DISTINCT FROM 'toolbox-lip-sync'
          AND engine_id IS DISTINCT FROM 'toolbox-motion-control'
          AND engine_id IS DISTINCT FROM 'toolbox-focus-fix'
        AND status = 'completed'
        AND video_url ILIKE '%.fal.media/%'
        AND updated_at > NOW() - INTERVAL '7 days'
      ORDER BY updated_at ASC
      LIMIT 5`
  );

  for (const recoverable of recoverableCompletedJobs) {
    try {
      await linkFalJob({ jobId: recoverable.job_id });
      durableRecoveries += 1;
      console.info('[fal-poll] recovered durable media for completed job', {
        jobId: recoverable.job_id,
      });
    } catch (error) {
      durableRecoveryFailures += 1;
      console.warn('[fal-poll] durable media recovery deferred', {
        jobId: recoverable.job_id,
        error: sanitizeProviderMediaDiagnostics(error),
      });
    }
  }

  let mcpLibraryPromotions = 0;
  let mcpLibraryPromotionFailures = 0;
  try {
    const promotion = await backfillCompletedMcpJobOutputs({ limit: 5 });
    mcpLibraryPromotions = promotion.promoted;
    mcpLibraryPromotionFailures = promotion.failed;
  } catch (error) {
    mcpLibraryPromotionFailures = 1;
    console.warn('[fal-poll] MCP output library backfill deferred', { error: sanitizeProviderMediaDiagnostics(error) });
  }

  const { failed: provisionalFailures } = await reconcileStaleFalProvisionals();

  let finishing = { checked: 0, reconciled: 0, failures: 0 };
  try {
    finishing = await reconcileFinishingJobs();
  } catch {
    finishing.failures = 1;
    console.warn('[fal-poll] finishing reconciliation deferred');
  }
  let creatorOperations: Awaited<ReturnType<typeof refreshCreatorOperations>> = [];
  let subtitleOperations: unknown = null;
  try { creatorOperations = await refreshCreatorOperations(); }
  catch { console.warn('[fal-poll] creator operations reconciliation deferred'); }
  try { subtitleOperations = await reconcileSubtitleOperations(); }
  catch { console.warn('[fal-poll] subtitle operations reconciliation deferred'); }
  return NextResponse.json({
    ok: true,
    creatorOperations,
    subtitleOperations,
    checked: rows.length,
    updates,
    durableRecoveries,
    durableRecoveryFailures,
    mcpLibraryPromotions,
    mcpLibraryPromotionFailures,
    provisionalFailures,
    finishing,
  });
}
