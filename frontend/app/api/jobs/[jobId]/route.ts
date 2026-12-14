import { resolveFalJobQueue } from '@/server/fal-job-queue';
import { isHappyWanEngineId } from '@/lib/happywan';
import { type GeneratedVideoFacts } from '@/lib/generated-video-media-facts';
import { claimGenerationPoll } from '@/server/generation-poll-state';
import { refreshDirectGeneration } from '@/server/refresh-direct-generation';
import { recoverTerminalSeedanceWorkflow } from '@/server/seedance-workflow-terminal-recovery';
import { generationStage, type GenerationObservation } from '@/lib/generation-observation';
import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseConfigured, query } from '@/lib/db';
import { shouldUseFalApis } from '@/lib/result-provider';
import { resolveFalModelId } from '@/lib/fal-catalog';
import { getFalClient } from '@/lib/fal-client';
import { normalizeMediaUrl } from '@/lib/media';
import {
  buildNextProviderVideoCopyState,
  getProviderVideoCopyState,
  hasProviderVideoCopyCheckpoint,
  isProviderVideoCopyRetryDue,
  PROVIDER_VIDEO_COPY_RETRY_MESSAGE,
  shouldFailVideoJobOnProviderCopyMiss,
  shouldRetryProviderVideoCopy,
} from '@/server/provider-output-policy';
import { ensureJobThumbnail, isPlaceholderThumbnail } from '@/server/thumbnails';
import { ensureFastStartVideo } from '@/server/video-faststart';
import { getRouteAuthContext } from '@/lib/supabase-ssr';
import { extractRenderIds, extractRenderThumbUrls, parseStoredImageRenders } from '@/lib/image-renders';
import { VISITOR_WORKSPACE_ENABLED } from '@/lib/visitor-access';
import { getVisitorImageLikeJob, getVisitorStarterJob } from '@/server/visitor-workspace';
import { updateJobFromFalWebhook } from '@/server/fal-webhook-handler';
import { falQueueFailure } from '@/server/fal-webhook-errors';
import { readHappyWanFalQueueTimeout } from '@/server/fal-webhook-status';
import { applyOutputsToJobPayload, listJobOutputsByJobIds, upsertLegacyJobOutputs } from '@/server/media-library';
import type { JobOutputRecord } from '@/server/media-library-records';
import { readOrRepairJobDetailOutputs, withJobDetailReadAccess } from '../_lib/jobs-detail-media';
import { isOwnedPrivateVideoOutput, requiresPrivateHappyWanOutput } from '@/server/owned-private-video-output';
import { buildOwnedExternalFalVideoDetail, usesOwnedExternalFalVideoDetail } from '@/server/generations/external-fal-video-detail';
import { GenerationMediaOwnershipError } from '@/server/generations/generation-media-access';
import {
  getGenerationStatusRecordSurface,
  mapGenerationStatusRecordToWeb,
  readOwnedGenerationRecord,
  type GenerationStatusRecord,
} from '@/server/generations/generation-status';

export const dynamic = 'force-dynamic';

function json(body: unknown, init?: Parameters<typeof NextResponse.json>[1]) {
  const response = NextResponse.json(body, init);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

const FAL_COMPLETED_STATES = new Set(['COMPLETED', 'FINISHED', 'SUCCESS', 'SUCCEEDED']);
const FAL_FAILED_STATES = new Set(['FAILED', 'FAIL', 'ERROR', 'ERRORED', 'CANCELLED', 'CANCELED', 'ABORTED']);

export async function GET(_req: NextRequest, props: { params: Promise<{ jobId: string }> }) {
  const params = await props.params;
  const jobId = params.jobId;

  if (!isDatabaseConfigured()) {
    return json({ ok: false, error: 'Database unavailable' }, { status: 503 });
  }

  const { userId } = await getRouteAuthContext(_req);
  if (!userId) {
    if (VISITOR_WORKSPACE_ENABLED) {
      const visitorJob = await getVisitorStarterJob(jobId);
      if (visitorJob) {
        return json({
          ok: true,
          jobId: visitorJob.jobId,
          createdAt: visitorJob.createdAt,
          status: 'completed',
          progress: 100,
          videoUrl: visitorJob.videoUrl ?? undefined,
          thumbUrl: visitorJob.thumbUrl ?? undefined,
          aspectRatio: visitorJob.aspectRatio ?? undefined,
          pricing: visitorJob.pricingSnapshot ?? undefined,
          settingsSnapshot: visitorJob.settingsSnapshot,
          generationMode: visitorJob.generationMode,
          operation: visitorJob.operation,
          finalPriceCents: visitorJob.finalPriceCents ?? undefined,
          currency: visitorJob.currency ?? 'USD',
          paymentStatus: visitorJob.paymentStatus ?? 'curated',
          vendorAccountId: undefined,
          stripePaymentIntentId: undefined,
          stripeChargeId: undefined,
          batchId: undefined,
          groupId: undefined,
          iterationIndex: undefined,
          iterationCount: undefined,
          renderIds: visitorJob.renderIds ?? undefined,
          renderThumbUrls: visitorJob.renderThumbUrls ?? undefined,
          heroRenderId: visitorJob.heroRenderId ?? undefined,
          localKey: visitorJob.localKey ?? undefined,
          message: undefined,
          etaSeconds: undefined,
          etaLabel: undefined,
        });
      }
      const visitorImageJob = await getVisitorImageLikeJob(jobId);
      if (visitorImageJob) {
        return json({
          ok: true,
          jobId: visitorImageJob.jobId,
          createdAt: visitorImageJob.createdAt,
          status: 'completed',
          progress: 100,
          videoUrl: undefined,
          audioUrl: undefined,
          thumbUrl: visitorImageJob.thumbUrl ?? undefined,
          aspectRatio: visitorImageJob.aspectRatio ?? undefined,
          pricing: visitorImageJob.pricingSnapshot ?? undefined,
          settingsSnapshot: undefined,
          finalPriceCents: visitorImageJob.finalPriceCents ?? undefined,
          currency: visitorImageJob.currency ?? 'USD',
          paymentStatus: visitorImageJob.paymentStatus ?? 'curated',
          vendorAccountId: undefined,
          stripePaymentIntentId: undefined,
          stripeChargeId: undefined,
          batchId: undefined,
          groupId: undefined,
          iterationIndex: undefined,
          iterationCount: undefined,
          renderIds: visitorImageJob.renderIds ?? undefined,
          renderThumbUrls: visitorImageJob.renderThumbUrls ?? undefined,
          heroRenderId: visitorImageJob.heroRenderId ?? undefined,
          localKey: visitorImageJob.localKey ?? undefined,
          message: undefined,
          etaSeconds: undefined,
          etaLabel: undefined,
        });
      }
    }
    return json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  let job: GenerationStatusRecord | null;
  try {
    job = await readOwnedGenerationRecord({ userId, jobId });
  } catch (error) {
    console.warn('[api/jobs] query failed', error);
    return json({ ok: false, error: 'Database unavailable' }, { status: 503 });
  }

  if (!job) {
    return json({ ok: false, error: 'Not found' }, { status: 404 });
  }
  if (usesOwnedExternalFalVideoDetail(job)) {
    try { return json(await buildOwnedExternalFalVideoDetail(userId, job)); }
    catch (error) {
      if (error instanceof GenerationMediaOwnershipError) return json({ ok: false, error: 'Not found' }, { status: 404 });
      return json({ ok: false, error: 'Video temporarily unavailable' }, { status: 503 });
    }
  }
  // Finishing tools own their original output and provider reconciliation.
  if (job.surface === 'tool') return json(mapGenerationStatusRecordToWeb(job));
  let ownedOutputs: JobOutputRecord[] | undefined;
  const jobJson = async (result: ReturnType<typeof mapGenerationStatusRecordToWeb>) =>
    json(await withJobDetailReadAccess(userId, result, ownedOutputs));
  let statusCheckDegraded = false;
  if (job.provider && job.provider !== 'fal' && job.status !== 'completed' && job.status !== 'failed') {
    try {
      await refreshDirectGeneration(job.provider, job.job_id);
      job = await readOwnedGenerationRecord({ userId, jobId }) ?? job;
    } catch {
      statusCheckDegraded = true;
      console.warn('[api/jobs] direct status refresh deferred', { jobId });
    }
  }
  try { await recoverTerminalSeedanceWorkflow(job); }
  catch {
    statusCheckDegraded = true;
    console.warn('[api/jobs] terminal workflow reconciliation deferred', { jobId });
  }
  let normalizedVideoUrl = normalizeMediaUrl(job.video_url);
  let normalizedPreviewVideoUrl = normalizeMediaUrl(job.preview_video_url);
  let normalizedAudioUrl = normalizeMediaUrl(job.audio_url);
  let normalizedThumbUrl = normalizeMediaUrl(job.thumb_url);
  let parsedRenders = parseStoredImageRenders(job.render_ids);
  let parsedRenderIds = extractRenderIds(parsedRenders.entries);
  let parsedRenderThumbUrls = extractRenderThumbUrls(parsedRenders);
  let surface = getGenerationStatusRecordSurface(job);

  try {
    const outputMap = await listJobOutputsByJobIds([job.job_id], { ensureSchema: false });
    ownedOutputs = await readOrRepairJobDetailOutputs(job, outputMap.get(job.job_id));
    const enriched = applyOutputsToJobPayload(
      {
        jobId: job.job_id,
        videoUrl: normalizedVideoUrl,
        audioUrl: normalizedAudioUrl,
        previewVideoUrl: normalizedPreviewVideoUrl,
        thumbUrl: normalizedThumbUrl,
        renderIds: parsedRenderIds ?? null,
        renderThumbUrls: parsedRenderThumbUrls ?? null,
      },
      ownedOutputs
    );
    normalizedVideoUrl = enriched.videoUrl ?? null;
    normalizedAudioUrl = enriched.audioUrl ?? null;
    normalizedPreviewVideoUrl = enriched.previewVideoUrl ?? null;
    normalizedThumbUrl = enriched.thumbUrl ?? null;
    parsedRenderIds = enriched.renderIds ?? parsedRenderIds;
    parsedRenderThumbUrls = enriched.renderThumbUrls ?? parsedRenderThumbUrls;
  } catch (error) {
    console.warn('[api/jobs] media output detail enrichment failed', { jobId, error });
  }

  let providerCompleted = false;
  let providerPercent: GenerationObservation['providerPercent'];
  const deliveryQueued = requiresPrivateHappyWanOutput(job.engine_id, job.visibility === 'private')
    && hasProviderVideoCopyCheckpoint(job.settings_snapshot);
  const canPollFal = (
    !deliveryQueued &&
    surface !== 'audio' &&
    surface !== 'tool' &&
    shouldUseFalApis() &&
    (job.provider ?? 'fal') === 'fal' &&
    job.provider_job_id &&
    job.status !== 'completed' &&
    job.status !== 'failed'
  );
  const pollClaim = canPollFal ? await claimGenerationPoll(jobId) : null;
  if (pollClaim && job.provider_job_id) {
    try {
      const falModel = (await resolveFalModelId(job.engine_id)) ?? job.engine_id;
      const falClient = getFalClient();
      const queue = await resolveFalJobQueue({jobId:job.job_id,engineId:job.engine_id,
        requestId:job.provider_job_id,legacyModel:falModel},{client:falClient});
      const statusInfo = (await queue.status()
        .catch(() => null)) as Record<string, unknown> | null;
      if (!statusInfo) statusCheckDegraded = true;
      if (statusInfo) {
        await pollClaim.checked();
        const confirmedTimeout = readHappyWanFalQueueTimeout(job.engine_id, job.provider_job_id, statusInfo);
        if (confirmedTimeout) {
          await updateJobFromFalWebhook(confirmedTimeout, undefined, { jobId, engineId: job.engine_id });
          const latest = await readOwnedGenerationRecord({ userId, jobId });
          return latest
            ? await jobJson(mapGenerationStatusRecordToWeb(latest))
            : json({ ok: false, error: 'Not found' }, { status: 404 });
        }
        const state = typeof statusInfo.status === 'string' ? statusInfo.status.toUpperCase() : undefined;
        providerCompleted = Boolean(state && FAL_COMPLETED_STATES.has(state));
        const queueResult = providerCompleted
          ? await queue.result().catch(() => null) as Record<string, unknown> | null : null;
        if (providerCompleted && !queueResult) statusCheckDegraded = true;
        if (!queueResult && isHappyWanEngineId(job.engine_id)) providerCompleted = false;
        if (queueResult && state && FAL_COMPLETED_STATES.has(state)) {
          try {
            await updateJobFromFalWebhook({
              request_id: job.provider_job_id,
              status: 'completed',
              result: queueResult,
            });
            const refreshedJob = await readOwnedGenerationRecord({ userId, jobId });
            if (refreshedJob) {
              job = refreshedJob;
              normalizedVideoUrl = normalizeMediaUrl(job.video_url);
              normalizedPreviewVideoUrl = normalizeMediaUrl(job.preview_video_url);
              normalizedAudioUrl = normalizeMediaUrl(job.audio_url);
              normalizedThumbUrl = normalizeMediaUrl(job.thumb_url);
              parsedRenders = parseStoredImageRenders(job.render_ids);
              parsedRenderIds = extractRenderIds(parsedRenders.entries);
              parsedRenderThumbUrls = extractRenderThumbUrls(parsedRenders);
              surface = getGenerationStatusRecordSurface(job);
            }
          } catch (refreshError) {
            statusCheckDegraded = true;
            console.warn('[api/jobs] failed to apply Fal completed result', {
              jobId,
              providerJobId: job.provider_job_id,
              error: refreshError,
            });
          }
        }
        const sj = (queueResult ? { ...statusInfo, response: queueResult, output: queueResult } : statusInfo) as {
          response?: { video?: { url?: string } };
          output?: { video?: string };
          video_url?: string;
          status?: string;
          state?: string;
          progress?: number;
          percent?: number;
        };
        const vUrl: string | undefined = sj?.response?.video?.url || sj?.output?.video || sj?.video_url;
        const st: string | undefined = sj?.status || sj?.state;
        const prog = sj?.progress ?? sj?.percent;
        // Only a finite field in this provider response has provider provenance.
        if (typeof prog === 'number' && Number.isFinite(prog)) {
          providerPercent = { value: Math.max(0, Math.min(100, prog)), source: 'provider', provider: 'fal' };
        }
        let polledVideoMediaFacts: GeneratedVideoFacts | undefined;
        let status = job.status ?? 'queued';
        let progress = job.progress ?? 0;
        let videoUrl = normalizedVideoUrl;
        let thumbUrl = normalizedThumbUrl ?? null;
        let message = job.message ?? null;
        let providerVideoCopyStateJson: string | null = null;
        let failureCode: string | null = null;
        const privateOutput = requiresPrivateHappyWanOutput(job.engine_id, job.visibility === 'private');
        if (privateOutput && typeof vUrl === 'string' && !queueResult && st && FAL_COMPLETED_STATES.has(st.toUpperCase())) {
          await updateJobFromFalWebhook({
            request_id: job.provider_job_id,
            status: 'completed',
            result: { video: { url: vUrl } },
          });
          const latest = await readOwnedGenerationRecord({ userId, jobId });
          if (latest) return await jobJson(mapGenerationStatusRecordToWeb(latest));
        } else if (!privateOutput && vUrl && !queueResult && surface !== 'upscale') {
          const normalizedProviderVideoUrl = normalizeMediaUrl(vUrl) ?? vUrl;
          const strictCopyRequired = shouldFailVideoJobOnProviderCopyMiss({
            provider: job.provider ?? 'fal',
            sourceUrl: normalizedProviderVideoUrl,
            copiedUrl: null,
            currentJobStatus: job.status,
          });
          const shouldAttemptProviderCopy =
            !strictCopyRequired || isProviderVideoCopyRetryDue(getProviderVideoCopyState(job.settings_snapshot));
          const copiedVideoUrl = shouldAttemptProviderCopy
            ? await ensureFastStartVideo({
                jobId,
                userId: job.user_id ?? undefined,
                videoUrl: normalizedProviderVideoUrl,
                onVideoMediaFacts: (facts) => { polledVideoMediaFacts = facts; },
              })
            : null;
          const providerCopyMissing = shouldFailVideoJobOnProviderCopyMiss({
            provider: job.provider ?? 'fal',
            sourceUrl: normalizedProviderVideoUrl,
            copiedUrl: copiedVideoUrl,
            currentJobStatus: job.status,
          });
          if (!providerCopyMissing) {
            status = 'completed';
            progress = 100;
            videoUrl = copiedVideoUrl ?? normalizedProviderVideoUrl;
            message = null;
            if (/^https?:\/\//i.test(vUrl) && isPlaceholderThumbnail(thumbUrl)) {
              const generatedThumb = await ensureJobThumbnail({
                jobId,
                privateOutput: job.visibility === 'private',
                userId: job.user_id ?? undefined,
                videoUrl,
                aspectRatio: job.aspect_ratio ?? undefined,
                existingThumbUrl: thumbUrl ?? undefined,
                force: true,
              });
              if (generatedThumb) {
                thumbUrl = generatedThumb;
              }
            }
            if (!thumbUrl) {
              thumbUrl = normalizedThumbUrl ?? null;
            }
          } else if (!shouldAttemptProviderCopy) {
            status = 'processing';
            progress = 90;
            message = PROVIDER_VIDEO_COPY_RETRY_MESSAGE;
            videoUrl = normalizedVideoUrl;
          } else {
            const nextCopyState = buildNextProviderVideoCopyState(job.settings_snapshot, {
              providerStatus: st ?? 'completed',
              reason: 'provider_video_copy_failed',
            });
            providerVideoCopyStateJson = JSON.stringify(nextCopyState);
            if (shouldRetryProviderVideoCopy({ state: nextCopyState, createdAt: String(job.created_at) })) {
              status = 'processing';
              progress = 90;
              message = PROVIDER_VIDEO_COPY_RETRY_MESSAGE;
              videoUrl = normalizedVideoUrl;
            }
          }
        } else if (st && FAL_FAILED_STATES.has(st.toUpperCase())) {
          status = 'failed';
          const failure = falQueueFailure(statusInfo, job.provider_job_id);
          failureCode = failure.failureCode;
          if (failureCode || isHappyWanEngineId(job.engine_id)) message = failure.message;
        } else if (st?.toUpperCase() === 'IN_PROGRESS' && job.status !== 'completed' && job.status !== 'failed') {
          status = 'running';
          if (providerPercent) progress = Math.round(providerPercent.value);
        }
        if (status !== job.status || progress !== job.progress || videoUrl !== normalizedVideoUrl || thumbUrl !== normalizedThumbUrl) {
          const updated = await query<{ job_id: string; settings_snapshot: unknown }>(
            `UPDATE app_jobs
                SET status = $1,
                    progress = $2,
                    video_url = $3,
                    thumb_url = $4,
                    preview_frame = $5,
                    message = $7,
                    settings_snapshot = CASE
                      WHEN $10::jsonb IS NOT NULL THEN jsonb_set(COALESCE(settings_snapshot, '{}'::jsonb), '{providerFailure}', $10::jsonb, true)
                      WHEN $8::jsonb IS NOT NULL THEN jsonb_set(COALESCE(settings_snapshot, '{}'::jsonb), '{providerVideoCopy}', $8::jsonb, true)
                      ELSE settings_snapshot
                    END
              WHERE job_id = $6 AND (status IS NULL OR status NOT IN ('completed', 'failed'))
                AND (NOT $9::boolean OR jsonb_typeof(settings_snapshot->'providerVideoCopy') IS DISTINCT FROM 'object')
              RETURNING job_id, CASE WHEN $10::jsonb IS NOT NULL THEN settings_snapshot END AS settings_snapshot`,
            [status, progress, videoUrl ?? null, thumbUrl ?? null, thumbUrl ?? null, jobId, message, providerVideoCopyStateJson, privateOutput,
              failureCode ? JSON.stringify({ failureCode }) : null]
          );
          if (!updated.length) {
            // A webhook may have completed the job while this status request was in flight.
            const latest = await readOwnedGenerationRecord({ userId, jobId });
            return latest ? await jobJson(mapGenerationStatusRecordToWeb(latest)) : json({ ok: false, error: 'Not found' }, { status: 404 });
          }
          if (status === 'completed' && videoUrl && polledVideoMediaFacts) {
            await upsertLegacyJobOutputs({ job_id: job.job_id, user_id: job.user_id, surface: job.surface,
              video_url: videoUrl, video_media_facts: polledVideoMediaFacts, thumb_url: thumbUrl,
              preview_video_url: normalizedPreviewVideoUrl, duration_sec: job.duration_sec, status,
            }).catch((error) => { console.warn('[api/jobs] failed to persist measured output', { jobId, error }); });
          }
          return await jobJson(
            mapGenerationStatusRecordToWeb(failureCode ? { ...job, settings_snapshot: updated[0].settings_snapshot } : job, {
              status,
              observation: { stage: generationStage(status, providerCompleted || Boolean(providerVideoCopyStateJson) || getProviderVideoCopyState(job.settings_snapshot).attempts > 0), providerPercent, degraded: statusCheckDegraded },
              progress, videoUrl, thumbUrl, message,
              previewVideoUrl: normalizedPreviewVideoUrl, audioUrl: normalizedAudioUrl,
              renderIds: parsedRenderIds, renderThumbUrls: parsedRenderThumbUrls,
              useFallbackSettingsSnapshot: false,
            })
          );
        }
      }
    } catch {
      statusCheckDegraded = true;
    } finally {
      await pollClaim.release();
    }
  }

  let repairedVideoMediaFacts: GeneratedVideoFacts | undefined;
  let responseVideoUrl = normalizedVideoUrl;
  let shouldSyncJobOutputs = false;
  const privateOutput = requiresPrivateHappyWanOutput(job.engine_id, job.visibility === 'private');
  if (surface !== 'audio' && job.status === 'completed' && responseVideoUrl) {
    const fastStartVideo = privateOutput ? null : await ensureFastStartVideo({
      jobId,
      userId: job.user_id ?? undefined,
      videoUrl: responseVideoUrl,
      onVideoMediaFacts: (facts) => { repairedVideoMediaFacts = facts; },
    });
    if (
      shouldFailVideoJobOnProviderCopyMiss({
        provider: job.provider ?? 'fal',
        sourceUrl: responseVideoUrl,
        copiedUrl: fastStartVideo,
        currentJobStatus: job.status,
      })
    ) {
      responseVideoUrl = null;
    }
    if (fastStartVideo && fastStartVideo !== responseVideoUrl) {
      responseVideoUrl = fastStartVideo;
      shouldSyncJobOutputs = true;
      await query(
        `UPDATE app_jobs
            SET video_url = $2,
                updated_at = NOW()
          WHERE job_id = $1`,
        [jobId, fastStartVideo]
      ).catch((error) => {
        console.warn('[api/jobs] failed to persist fast-start video', { jobId, error });
      });
    }
    if (responseVideoUrl && isPlaceholderThumbnail(normalizedThumbUrl)
      && (!privateOutput || (!deliveryQueued && isOwnedPrivateVideoOutput(responseVideoUrl, userId)))) {
      const generatedThumb = await ensureJobThumbnail({
        jobId,
        privateOutput: job.visibility === 'private',
        userId: job.user_id ?? undefined,
        videoUrl: responseVideoUrl,
        aspectRatio: job.aspect_ratio ?? undefined,
        existingThumbUrl: normalizedThumbUrl ?? undefined,
        force: true,
      });
      if (generatedThumb) {
        normalizedThumbUrl = normalizeMediaUrl(generatedThumb) ?? generatedThumb;
        shouldSyncJobOutputs = true;
        await query(
          `UPDATE app_jobs
              SET thumb_url = $2,
                  preview_frame = $2,
                  updated_at = NOW()
            WHERE job_id = $1`,
          [jobId, normalizedThumbUrl]
        ).catch((error) => {
          console.warn('[api/jobs] failed to persist generated thumbnail', { jobId, error });
        });
      }
    }
    if (shouldSyncJobOutputs) {
      await upsertLegacyJobOutputs({
        job_id: job.job_id,
        user_id: job.user_id,
        surface: job.surface,
        video_url: responseVideoUrl,
        video_media_facts: repairedVideoMediaFacts,
        audio_url: normalizedAudioUrl,
        thumb_url: normalizedThumbUrl,
        preview_frame: normalizedThumbUrl,
        preview_video_url: normalizedPreviewVideoUrl,
        render_ids: job.render_ids,
        duration_sec: job.duration_sec,
        status: job.status,
      }).catch((error) => {
        console.warn('[api/jobs] failed to sync repaired job outputs', { jobId, error });
      });
      ownedOutputs = undefined;
    }
  }

  const checks = await query<{ checked_at: string | null }>(
    'SELECT checked_at FROM generation_poll_state WHERE job_id=$1', [jobId]);
  const checkedAt = checks[0]?.checked_at ? new Date(checks[0].checked_at).getTime() : undefined;
  return jobJson(
    mapGenerationStatusRecordToWeb(job, {
      observation: { stage: generationStage(job.status, providerCompleted || deliveryQueued || getProviderVideoCopyState(job.settings_snapshot).attempts > 0),
        providerPercent, checkedAt, degraded: statusCheckDegraded || (!deliveryQueued && !checkedAt && job.status !== 'completed' && job.status !== 'failed') },
      videoUrl: responseVideoUrl,
      previewVideoUrl: normalizedPreviewVideoUrl,
      audioUrl: normalizedAudioUrl,
      thumbUrl: normalizedThumbUrl,
      renderIds: parsedRenderIds,
      renderThumbUrls: parsedRenderThumbUrls,
    })
  );
}

export async function PATCH(req: NextRequest, props: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await props.params;
  if (!isDatabaseConfigured()) {
    return json({ ok: false, error: 'Database unavailable' }, { status: 503 });
  }

  const { userId } = await getRouteAuthContext(req);
  if (!userId) {
    return json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const payload = (await req.json().catch(() => null)) as { hidden?: unknown } | null;
  if (payload?.hidden !== true) {
    return json({ ok: false, error: 'Unsupported patch' }, { status: 400 });
  }

  try {
    const rows = await query<{ job_id: string }>(
      `UPDATE app_jobs
          SET hidden = $1,
              updated_at = NOW()
        WHERE job_id = $2
          AND user_id = $3
        RETURNING job_id`,
      [true, jobId, userId]
    );
    if (!rows.length) {
      return json({ ok: false, error: 'Not found' }, { status: 404 });
    }
    return json({ ok: true, jobId, hidden: true });
  } catch (error) {
    console.warn('[api/jobs] failed to patch job', { jobId, error });
    return json({ ok: false, error: 'Database unavailable' }, { status: 503 });
  }
}
