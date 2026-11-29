import { claimWanReferenceOutput, isWanReferenceOutput } from '@/server/wan-reference-output';
import { recoverWanReference, type WanReferenceRecoveryDeps } from '@/server/wan-reference-recovery';
import { wanTransports, type WanDirectProvider, type WanPollOverrides } from '@/server/video-providers/wan-transports';
import { claimGenerationPoll } from '@/server/generation-poll-state';
import { NextResponse } from 'next/server';
import { query, withDbTransaction } from '@/lib/db';
import { withWalletFailureSettlement, type WalletFailureSettlementDependencies } from '@/server/fal-webhook-refunds';
import { falBackedVideoRouterProfile } from '@/server/video-providers/videorouter/fal-backed-profiles';
import {
  buildNextProviderVideoCopyState,
  getProviderVideoCopyState,
  isProviderVideoCopyRetryDue,
  PROVIDER_VIDEO_COPY_RETRY_MESSAGE,
  shouldRetryProviderVideoCopy,
} from '@/server/provider-output-policy';
import { ensureJobThumbnail, isPlaceholderThumbnail } from '@/server/thumbnails';
import { ensureFastStartVideo } from '@/server/video-faststart';
import { generateAndPersistJobKeyframes } from '@/server/video-keyframes';
import { generateAndPersistJobPreviewVideo } from '@/server/video-preview';
import { mapLegacyJobRowToOutputs, upsertLegacyJobOutputs } from '@/server/media-library';
import { persistAvailableJobOutputs } from '@/server/media-library/job-outputs';
import { promoteCompletedMcpJobOutputs } from '@/server/media-library/mcp-output-assets';
import { detectVideoDimensions } from '@/server/media/detect-has-audio';
import { formatAspectRatioLabel } from '@/server/fal-webhook-media';
import {
  toUserFacingFailureMessage,
} from '@/server/user-facing-failure-messages';
import { classifyAlibabaModelStudioError } from '@/server/video-providers/alibaba-model-studio/errors';
import {
  ALIBABA_MODEL_STUDIO_PROVIDER,
  resolveAlibabaModelRoute,
} from '@/server/video-providers/alibaba-model-studio/model-map';
import {
  findProviderAttemptForJob,
  markProviderAttemptFailed,
  markProviderAttemptFinished,
  type ProviderAttemptRef,
} from '@/server/video-providers/provider-attempts';
import type { NormalizedVideoProviderTask } from '@/server/video-providers/types';

type QueryFn = <T = unknown>(sql: string, params?: unknown[]) => Promise<T[]>;

type AlibabaPendingJob = {
  provider?: WanDirectProvider;
  job_id: string;
  user_id: string | null;
  engine_id: string;
  engine_label: string;
  provider_job_id: string;
  status: string;
  duration_sec: number;
  thumb_url: string | null;
  preview_video_url: string | null;
  keyframe_urls: unknown;
  aspect_ratio: string | null;
  has_audio: boolean | null;
  final_price_cents: number | null;
  pricing_snapshot: unknown;
  settings_snapshot: unknown;
  currency: string | null;
  payment_status: string | null;
  updated_at: string;
  created_at: string;
};

type AlibabaPollDeps = WanPollOverrides & {
  queryFn?: QueryFn;
  settlement?: WalletFailureSettlementDependencies;
  wanReferenceRecovery?: WanReferenceRecoveryDeps;
  claimPollFn?: typeof claimGenerationPoll;
  ensureFastStartVideoFn?: typeof ensureFastStartVideo;
  detectVideoDimensionsFn?: typeof detectVideoDimensions;
  ensureJobThumbnailFn?: typeof ensureJobThumbnail;
  upsertLegacyJobOutputsFn?: typeof upsertLegacyJobOutputs;
  generateAndPersistJobPreviewVideoFn?: typeof generateAndPersistJobPreviewVideo;
  generateAndPersistJobKeyframesFn?: typeof generateAndPersistJobKeyframes;
};

const POLL_INITIAL_DELAY_MS = 5_000;
const DEFAULT_POLL_MAX_DURATION_MINUTES = 185;
const ACTIVE_JOB_STATUSES = ['pending', 'queued', 'running', 'processing', 'in_progress'];
const STALLED_MESSAGE = 'This render needs manual review before retrying or refunding.';

function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : fallback;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function cleanString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function nestedValue(snapshot: unknown, key: string): unknown {
  const record = asRecord(snapshot);
  return record?.[key] ?? asRecord(record?.core)?.[key];
}

function modeForJob(job: AlibabaPendingJob): string {
  return cleanString(nestedValue(job.settings_snapshot, 'inputMode'))
    ?? cleanString(nestedValue(job.settings_snapshot, 'mode'))
    ?? 't2v';
}

function resolutionForJob(job: AlibabaPendingJob): string {
  return cleanString(nestedValue(job.settings_snapshot, 'resolution')) ?? '720p';
}

function costForJob(job: AlibabaPendingJob, task?: NormalizedVideoProviderTask) {
  return wanTransports[job.provider ?? ALIBABA_MODEL_STUDIO_PROVIDER].estimateCost(job, task, resolutionForJob(job));
}

function costBreakdown(job: AlibabaPendingJob, task: NormalizedVideoProviderTask, purchasedModel?: string | null) {
  const estimate = costForJob(job, task);
  const route = resolveAlibabaModelRoute(job.engine_id, modeForJob(job));
  const provider = job.provider ?? ALIBABA_MODEL_STUDIO_PROVIDER;
  const pinnedModel = provider === 'videorouter'
    ? cleanString(purchasedModel) ?? falBackedVideoRouterProfile(job.engine_id)?.providerModel
    : undefined;
  return {
    provider,
    provider_cost_source: estimate.source,
    provider_model: pinnedModel ?? (route ? wanTransports[provider].modelId(route) : null),
    mode: modeForJob(job),
    duration_sec: job.duration_sec,
    has_audio: job.has_audio === true,
    resolution: resolutionForJob(job),
    provider_cost_units: estimate.providerCostUnits,
    provider_cost_status: estimate.status,
    input_video_duration_sec: estimate.inputVideoDurationSec,
    output_video_duration_sec: estimate.outputVideoDurationSec,
    provider_cost_usd: estimate.providerCostUsd,
    provider_cost_usd_effective: estimate.status === 'provider_reported' ? estimate.providerCostUsd : null,
    vendor_cost_usd: estimate.providerCostUsd,
  };
}

async function findAttempt(job: AlibabaPendingJob, queryFn: QueryFn) {
  return findProviderAttemptForJob({
    publicJobId: job.job_id,
    provider: job.provider ?? ALIBABA_MODEL_STUDIO_PROVIDER,
    providerJobId: job.provider_job_id,
    queryFn,
  });
}

async function finishFailedAttempt(params: {
  job: AlibabaPendingJob;
  attempt: ProviderAttemptRef | null;
  errorCode: string | null;
  errorClass: string;
  responseSnapshot: unknown;
  queryFn: QueryFn;
  status?: 'failed' | 'polling_stalled';
  task?: NormalizedVideoProviderTask;
}) {
  if (!params.attempt) return;
  const estimate = costForJob(params.job, params.task);
  await markProviderAttemptFailed({
    attemptId: params.attempt.id,
    status: params.status,
    errorCode: params.errorCode,
    errorClass: params.errorClass,
    fallbackEligible: false,
    responseSnapshot: params.responseSnapshot,
    queryFn: params.queryFn,
  });
  await markProviderAttemptFinished({
    attemptId: params.attempt.id,
    status: params.status ?? 'failed',
    responseSnapshot: params.responseSnapshot,
    providerCostUnits: estimate.providerCostUnits,
    providerCostUsd: estimate.providerCostUsd,
    queryFn: params.queryFn,
  });
}

async function markJobFailed(
  job: AlibabaPendingJob,
  message: string,
  errorCode: string | null,
  responseSnapshot: unknown,
  queryFn: QueryFn,
  settlement: AlibabaPollDeps['settlement'],
  task?: NormalizedVideoProviderTask,
  storageCopyFailure = false
) {
  const provider = job.provider ?? ALIBABA_MODEL_STUDIO_PROVIDER;
  const userMessage = toUserFacingFailureMessage(message);
  const attempt = await findAttempt(job, queryFn);
  const obsolete = new Error('The accepted provider job has changed or already finished.');
  try {
    return await withWalletFailureSettlement(job.job_id, {
      engineLabel: job.engine_label, providerJobId: job.provider_job_id,
      failureMessage: userMessage, failureOrigin: 'provider_terminal_failure',
    }, async (tx) => {
      if (attempt && isWanReferenceOutput(attempt.requestSnapshot)) {
        const [evidence] = await tx.query<{observed: boolean}>(`SELECT
          (a.request_snapshot->>'wanOutputObserved'='true' OR EXISTS
            (SELECT 1 FROM job_outputs o WHERE o.job_id=$2)) IS TRUE AS observed
          FROM provider_attempts a WHERE a.id=$1`, [attempt.id, job.job_id]);
        if (evidence?.observed && !storageCopyFailure) throw obsolete;
      }
      const rows = await tx.query(
        `UPDATE app_jobs SET status = 'failed', progress = 0, message = $2, provisional = FALSE, updated_at = NOW()
          WHERE job_id = $1 AND status = ANY($3::text[]) AND provider = $4 AND provider_job_id = $5
          RETURNING job_id`,
        [job.job_id, userMessage, ACTIVE_JOB_STATUSES, provider, job.provider_job_id],
      );
      if (!rows.length) throw obsolete;
      await finishFailedAttempt({
        job, attempt, errorCode, errorClass: 'provider_terminal_failure', responseSnapshot, queryFn: tx.query, task,
      });
      return true;
    }, settlement);
  } catch (error) {
    if (error === obsolete) return false;
    throw error;
  }
}

async function markJobStalled(job: AlibabaPendingJob, queryFn: QueryFn) {
  const rows = await queryFn<{ job_id: string }>(
    `UPDATE app_jobs
        SET status = 'provider_polling_stalled', progress = GREATEST(progress, 90),
            message = $2, provisional = FALSE, updated_at = NOW()
      WHERE job_id = $1 AND status = ANY($3::text[]) AND provider = $4 AND provider_job_id = $5
      AND NOT EXISTS (SELECT 1 FROM provider_attempts a WHERE a.job_id=app_jobs.id
        AND a.provider_job_id=$5 AND a.provider=$4 AND (a.request_snapshot->>'wanCopyUntil')::timestamptz>NOW())
      RETURNING job_id`,
    [job.job_id, STALLED_MESSAGE, ACTIVE_JOB_STATUSES, job.provider ?? ALIBABA_MODEL_STUDIO_PROVIDER, job.provider_job_id]
  );
  if (!rows.length) return false;
  await finishFailedAttempt({
    job,
    attempt: await findAttempt(job, queryFn),
    status: 'polling_stalled',
    errorCode: (job.provider ?? ALIBABA_MODEL_STUDIO_PROVIDER).toUpperCase() + '_POLLING_STALLED',
    errorClass: 'polling_stalled',
    responseSnapshot: { message: STALLED_MESSAGE },
    queryFn,
  });
  return true;
}

async function deferStorageCopyRetry(
  job: AlibabaPendingJob,
  task: NormalizedVideoProviderTask,
  queryFn: QueryFn,
  settlement: AlibabaPollDeps['settlement']
) {
  const nextCopyState = buildNextProviderVideoCopyState(job.settings_snapshot, {
    providerStatus: task.rawStatus,
    reason: 'provider_video_copy_failed',
  });
  if (!shouldRetryProviderVideoCopy({ state: nextCopyState, createdAt: job.created_at })) {
    await markJobFailed(
      job,
      `The output video could not be prepared for download after ${nextCopyState.attempts} attempts.`,
      task.errorCode ?? task.rawStatus,
      task.raw,
      queryFn, settlement, task, true
    );
    return;
  }
  await queryFn(
    `UPDATE app_jobs
        SET status = 'processing', progress = GREATEST(progress, 90), message = $2,
            settings_snapshot = jsonb_set(COALESCE(settings_snapshot, '{}'::jsonb), '{providerVideoCopy}', $3::jsonb, true),
            updated_at = NOW()
      WHERE job_id = $1 AND status = ANY($4::text[]) AND provider = $5 AND provider_job_id = $6`,
    [job.job_id, PROVIDER_VIDEO_COPY_RETRY_MESSAGE, JSON.stringify(nextCopyState), ACTIVE_JOB_STATUSES, job.provider ?? ALIBABA_MODEL_STUDIO_PROVIDER, job.provider_job_id]
  );
}

export async function runAlibabaModelStudioPoll(options: { jobId?: string; provider?: WanDirectProvider; deps?: AlibabaPollDeps } = {}) {
  const deps = options.deps ?? {};
  const queryFn = deps.queryFn ?? query;
  const provider = options.provider ?? ALIBABA_MODEL_STUDIO_PROVIDER;
  if (!wanTransports[provider].pollEnabled() && !deps.queryFn) {
    return NextResponse.json({ ok: true, enabled: false, checked: 0, updates: 0 });
  }
  const rows = await queryFn<AlibabaPendingJob>(
    `SELECT job_id, user_id, engine_id, engine_label, provider_job_id, status, duration_sec, thumb_url, provider,
            to_jsonb(app_jobs)->>'preview_video_url' AS preview_video_url,
            to_jsonb(app_jobs)->'keyframe_urls' AS keyframe_urls,
            aspect_ratio, has_audio, final_price_cents, pricing_snapshot, settings_snapshot,
            currency, payment_status, updated_at, created_at
       FROM app_jobs
      WHERE provider = $1 AND provider_job_id IS NOT NULL AND status = ANY($2::text[])
      AND ($3::text IS NULL OR job_id = $3)
      ORDER BY updated_at ASC
      LIMIT 10`,
    [provider, ACTIVE_JOB_STATUSES, options.jobId ?? null]
  );
  if (!rows.length) return NextResponse.json({ ok: true, enabled: true, checked: 0, updates: 0 });

  const ensureFastStartVideoFn = deps.ensureFastStartVideoFn ?? ensureFastStartVideo;
  const detectVideoDimensionsFn = deps.detectVideoDimensionsFn ?? detectVideoDimensions;
  const ensureJobThumbnailFn = deps.ensureJobThumbnailFn ?? ensureJobThumbnail;
  const upsertLegacyJobOutputsFn = deps.upsertLegacyJobOutputsFn ?? upsertLegacyJobOutputs;
  const generateAndPersistJobPreviewVideoFn =
    deps.generateAndPersistJobPreviewVideoFn ?? generateAndPersistJobPreviewVideo;
  const generateAndPersistJobKeyframesFn =
    deps.generateAndPersistJobKeyframesFn ?? generateAndPersistJobKeyframes;
  const maxDurationMs =
    positiveInt(process.env.ALIBABA_MODEL_STUDIO_POLL_MAX_MINUTES, DEFAULT_POLL_MAX_DURATION_MINUTES) * 60_000;
  let updates = 0;

  for (const job of rows) {
    const updatedAtMs = Date.parse(job.updated_at);
    if (Number.isFinite(updatedAtMs) && Date.now() - updatedAtMs < POLL_INITIAL_DELAY_MS) continue;
    const createdAtMs = Date.parse(job.created_at);
    if (Number.isFinite(createdAtMs) && Date.now() - createdAtMs > maxDurationMs) {
      if (await markJobStalled(job, queryFn)) updates += 1;
      continue;
    }

    const pollClaim = await (deps.claimPollFn ?? claimGenerationPoll)(job.job_id, queryFn);
    if (!pollClaim) continue;
    let releaseCopy: (() => Promise<void>) | undefined;
    try {
      const attempt = await findAttempt(job, queryFn);
      const task = await wanTransports[provider].readTask(job.provider_job_id,
        resolveAlibabaModelRoute(job.engine_id, modeForJob(job))?.family === 'wan3', deps);
      if (task.providerJobId !== job.provider_job_id) throw new Error('Provider returned a different task ID.');
      await pollClaim.checked();
      const estimate = costForJob(job, task);
      if (task.status === 'queued' || task.status === 'running') {
        const progressRows = await queryFn<{ job_id: string }>(
          `UPDATE app_jobs
              SET status = $2, progress = GREATEST(progress, $3), message = $4, updated_at = NOW()
            WHERE job_id = $1 AND status = ANY($5::text[]) AND provider = $6 AND provider_job_id = $7
            RETURNING job_id`,
          [
            job.job_id,
            task.status === 'running' ? 'running' : 'queued',
            task.status === 'running' ? 50 : 15,
            'Render is in progress.',
            ACTIVE_JOB_STATUSES, provider, job.provider_job_id,
          ]
        );
        if (!progressRows.length) continue;
        if (attempt) {
          await markProviderAttemptFinished({
            attemptId: attempt.id,
            status: 'polling',
            responseSnapshot: task.raw,
            providerCostUnits: estimate.providerCostUnits,
            providerCostUsd: estimate.providerCostUsd,
            queryFn,
          });
        }
        updates += 1;
        continue;
      }
      if (task.status === 'failed') {
        if (provider === 'videorouter' && await recoverWanReference(job, attempt, task, queryFn,
          deps.settlement?.withTransaction, deps.wanReferenceRecovery)) {
          updates += 1;
          continue;
        }
        if (await markJobFailed(
          job,
          task.message ?? 'The render failed before producing a usable output.',
          task.errorCode ?? task.rawStatus,
          task.raw,
          queryFn, deps.settlement, task
        )) updates += 1;
        continue;
      }
      if (!task.videoUrl) {
        if (await markJobFailed(job, 'The render completed but returned no video URL.', task.rawStatus, task.raw, queryFn, deps.settlement)) {
          updates += 1;
        }
        continue;
      }

      const copyState = getProviderVideoCopyState(job.settings_snapshot);
      if (!isProviderVideoCopyRetryDue(copyState)) continue;
      const guardedCopy = attempt && isWanReferenceOutput(attempt.requestSnapshot);
      if (guardedCopy) {
        const claim = await claimWanReferenceOutput(job, attempt.id, queryFn);
        if (!claim) continue;
        releaseCopy = claim;
      }
      const copiedVideoUrl = await ensureFastStartVideoFn({
        jobId: job.job_id,
        userId: job.user_id ?? undefined,
        videoUrl: task.videoUrl,
        ...(guardedCopy ? { idempotentOutput: true } : {}),
      });
      if (!copiedVideoUrl) {
        await deferStorageCopyRetry(job, task, queryFn, deps.settlement);
        updates += 1;
        continue;
      }

      const dimensions = await detectVideoDimensionsFn(copiedVideoUrl).catch(() => null);
      const detectedAspectRatio = dimensions
        ? formatAspectRatioLabel(dimensions.width, dimensions.height)
        : null;
      const effectiveAspectRatio = detectedAspectRatio ?? job.aspect_ratio ?? '16:9';
      let thumb = job.thumb_url ?? '/assets/frames/thumb-16x9.svg';
      if (isPlaceholderThumbnail(thumb)) {
        thumb = await ensureJobThumbnailFn({
          jobId: job.job_id,
          userId: job.user_id ?? undefined,
          videoUrl: copiedVideoUrl,
          aspectRatio: effectiveAspectRatio,
          existingThumbUrl: thumb,
        }) ?? thumb;
      }
      const completeJob = (execute: QueryFn) => execute<{ job_id: string }>(
        `UPDATE app_jobs
            SET status = 'completed', progress = 100, video_url = $2, thumb_url = $3,
                preview_frame = $3, message = NULL, cost_breakdown_usd = $4::jsonb,
                aspect_ratio = COALESCE($5, aspect_ratio),
                settings_snapshot = CASE
                  WHEN $5::text IS NOT NULL
                    THEN jsonb_set(COALESCE(settings_snapshot, '{}'::jsonb), '{core,aspectRatio}', to_jsonb($5::text), true)
                  ELSE settings_snapshot
                END,
                provisional = FALSE, updated_at = NOW()
          WHERE job_id = $1 AND status = ANY($6::text[]) AND provider = $7 AND provider_job_id = $8
          RETURNING job_id`,
        [
          job.job_id,
          copiedVideoUrl,
          thumb,
          JSON.stringify(costBreakdown(job, task, attempt?.providerModel)),
          detectedAspectRatio,
          ACTIVE_JOB_STATUSES, provider, job.provider_job_id,
        ]
      );
      const output = {
        job_id: job.job_id,
        user_id: job.user_id,
        surface: 'video',
        video_url: copiedVideoUrl,
        audio_url: null,
        thumb_url: thumb,
        preview_frame: thumb,
        preview_video_url: job.preview_video_url,
        video_width: dimensions?.width ?? null,
        video_height: dimensions?.height ?? null,
        render_ids: null,
        duration_sec: job.duration_sec,
        status: 'completed',
      } as const;
      if (guardedCopy) {
        // Commit the durable job and library slot together. A projection error can then retry the same stored original.
        const tx = deps.settlement?.withTransaction ?? withDbTransaction;
        const outputs = await tx(async executor => {
          if (!(await completeJob(executor.query)).length) return [];
          const saved = await persistAvailableJobOutputs(mapLegacyJobRowToOutputs(output), {executor});
          if (!saved.length) throw new Error('Video library projection unavailable.');
          await markProviderAttemptFinished({attemptId: attempt.id, status:'completed', responseSnapshot:task.raw,
            providerCostUnits:estimate.providerCostUnits, providerCostUsd:estimate.providerCostUsd, queryFn:executor.query});
          return saved;
        });
        if (!outputs.length) continue;
        await promoteCompletedMcpJobOutputs(outputs).catch(() => console.warn('[wan-reference] library promotion pending', {jobId:job.job_id}));
      } else {
        if (!(await completeJob(queryFn)).length) continue;
        await upsertLegacyJobOutputsFn(output);
      }
      await Promise.allSettled([
        generateAndPersistJobPreviewVideoFn({
          jobId: job.job_id,
          userId: job.user_id,
          videoUrl: copiedVideoUrl,
          existingPreviewVideoUrl: job.preview_video_url,
        }),
        generateAndPersistJobKeyframesFn({
          jobId: job.job_id,
          userId: job.user_id,
          videoUrl: copiedVideoUrl,
          durationSec: job.duration_sec,
          existingKeyframeUrls: job.keyframe_urls,
        }),
      ]);
      if (attempt && !guardedCopy) {
        await markProviderAttemptFinished({
          attemptId: attempt.id,
          status: 'completed',
          responseSnapshot: task.raw,
          providerCostUnits: estimate.providerCostUnits,
          providerCostUsd: estimate.providerCostUsd,
          queryFn,
        });
      }
      updates += 1;
    } catch (error) {
      const normalized = classifyAlibabaModelStudioError(error);
      console.warn('[alibaba-model-studio-poll] status fetch failed', {
        jobId: job.job_id,
        errorClass: normalized.errorClass,
        code: normalized.code,
      });
      // Rotate failed attempts without claiming a successful provider observation.
      await queryFn(
        'UPDATE app_jobs SET updated_at = NOW() WHERE job_id = $1 AND status = ANY($2::text[]) AND provider = $3 AND provider_job_id = $4',
        [job.job_id, ACTIVE_JOB_STATUSES, provider, job.provider_job_id]
      );
    } finally {
      try { await releaseCopy?.(); } finally { await pollClaim.release(); }
    }
  }

  return NextResponse.json({ ok: true, enabled: true, checked: rows.length, updates });
}
