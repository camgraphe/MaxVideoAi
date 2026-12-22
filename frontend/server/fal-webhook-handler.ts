import { isKlingImageV4EngineId } from '@/lib/image/kling-image-v4';
import { resolveFalJobQueue } from '@/server/fal-job-queue';
import { captureCompletedFalDraftCache } from './fal-webhook-draft-cache';
import { isExternalFalImport } from './app-job-origin';
import { readGeneratedVideoFacts, type GeneratedVideoFacts } from '@/lib/generated-video-media-facts';
import { query, type QueryExecutor } from '@/lib/db';
import { syncProviderAttemptTerminalStatus } from '@/server/video-providers/provider-attempts';
import { withWalletFailureSettlement } from './fal-webhook-refunds';
import { createProvisionalJobFromWebhook } from './fal-webhook-provisional';
import type { AppJobRow } from './fal-webhook-types';
import { findFalWebhookJob, type FalWebhookJobBinding } from './fal-webhook-job-lookup';
import { persistPrivateFalVideoThumbnail, queuePrivateFalDelivery } from './private-fal-video-delivery';
import { normalizeMediaUrl } from '@/lib/media';
import { resolveFalModelId } from '@/lib/fal-catalog';
import { getFalClient } from '@/lib/fal-client';
import { ensureJobThumbnail, isPlaceholderThumbnail } from '@/server/thumbnails';
import { isOwnedPrivateVideoOutput, requiresOwnedPrivateFalOutput } from '@/server/owned-private-video-output';
import { ensureFastStartVideo } from '@/server/video-faststart';
import { generateAndPersistJobKeyframes } from '@/server/video-keyframes';
import { generateAndPersistJobPreviewVideo } from '@/server/video-preview';
import {
  buildNextProviderVideoCopyState,
  buildSafeProviderMediaLog,
  getProviderVideoCopyState,
  hasProviderVideoCopyCheckpoint,
  isProviderVideoCopyRetryDue,
  PROVIDER_VIDEO_COPY_FAILURE_MESSAGE,
  PROVIDER_VIDEO_COPY_RETRY_MESSAGE,
  shouldFailVideoJobOnProviderCopyMiss,
  shouldRetryProviderVideoCopy,
} from '@/server/provider-output-policy';
import { getFalEngineById } from '@/config/falEngines';
import { fetchFalJobMedia } from '@/server/fal-job-sync';
import { toFalFailureMessage } from '@/server/user-facing-failure-messages';
import { sanitizeProviderMediaDiagnostics } from '@/server/provider-media-diagnostics';
import { detectHasAudioStream, detectVideoDimensions } from '@/server/media/detect-has-audio';
import { upsertLegacyJobOutputs } from '@/server/media-library';
import { checkUpscaleDuration, rejectTruncatedUpscale } from './upscale-duration-integrity';
import { persistFalWebhookImageOutputs } from './fal-webhook-image-output';
import {
  falFailureDiagnostic, type FalFailureCode,
  extractIdentifiersFromPayload,
  extractMediaUrls,
  fallbackThumbnail,
  formatAspectRatioLabel,
  getUpscaleToolMediaType,
  inferEngineFromPayload,
  isCompletedFalStatus,
  isFailedFalStatus,
  normalizeFalQueueLogStatus,
  normalizeStatus,
  type FalWebhookPayload,
} from './fal-webhook-mapping';
export async function updateJobFromFalWebhook(
  rawPayload: unknown,
  copiedVideoFacts?: GeneratedVideoFacts,
  expectedJob?: FalWebhookJobBinding,
  options: { privateDeliveryJob?: FalWebhookJobBinding; failureCode?: FalFailureCode | null } = {}
): Promise<void> {
  const payload = (rawPayload ?? {}) as FalWebhookPayload;
  const requestId = payload.request_id ?? payload.requestId;
  if (!requestId) {
    throw new Error('Missing request_id in webhook payload');
  }

  const identifiers = extractIdentifiersFromPayload(payload);
  const boundJob = expectedJob ?? options.privateDeliveryJob;
  let job: AppJobRow | null = await findFalWebhookJob(requestId, identifiers, boundJob);
  if (boundJob && !job) return;

  if (!job) {
    job = await createProvisionalJobFromWebhook({ requestId, payload, identifiers });
  }

  if (!job) {
    console.warn('[fal-webhook] Unable to resolve job for provider_job_id', requestId);
    return;
  }

  // Imported results have their own adoption owner, with no application completion events.
  if (isExternalFalImport(job.settings_snapshot)) return;

  // Subtitle documents and rendered outputs have a separate durable completion owner.
  if (job.engine_id === 'toolbox-subtitles' || job.engine_id === 'toolbox-lip-sync' || job.engine_id === 'toolbox-motion-control' || job.engine_id === 'toolbox-focus-fix') return;

  const originalEngineId = job.engine_id;
  // Correlation can recover a submission whose acknowledgment or DB write was lost.
  if (identifiers.jobId === job.job_id && job.job_id.startsWith('tool_upscale_')) {
    await query(`UPDATE app_jobs SET provider_job_id = COALESCE(provider_job_id, $2), provider = 'fal',
      provisional = FALSE, updated_at = NOW() WHERE job_id = $1`, [job.job_id, requestId]);
  }
  const originalEngineLabel = job.engine_label;
  let effectiveEngineId = job.engine_id;
  let effectiveEngineLabel = job.engine_label;
  if (!effectiveEngineId || effectiveEngineId === 'fal-unknown') {
    const inferred = await inferEngineFromPayload(payload);
    if (inferred.engineId !== 'fal-unknown') {
      effectiveEngineId = inferred.engineId;
      effectiveEngineLabel = inferred.engineLabel ?? effectiveEngineLabel ?? inferred.engineId;
      job.engine_id = effectiveEngineId;
      job.engine_label = effectiveEngineLabel;
    }
  }
  if (originalEngineId !== effectiveEngineId && effectiveEngineId && effectiveEngineId !== 'fal-unknown') {
    console.info('[fal-webhook] inferred engine mapping', {
      requestId,
      engineId: effectiveEngineId,
      engineLabel: effectiveEngineLabel,
      originalEngineId,
      originalEngineLabel,
    });
  }

  const inferredEngine =
    (effectiveEngineId && effectiveEngineId !== 'fal-unknown' && getFalEngineById(effectiveEngineId)) ||
    (job.engine_id && job.engine_id !== 'fal-unknown' ? getFalEngineById(job.engine_id) : null);
  const upscaleToolMediaType = effectiveEngineId ? getUpscaleToolMediaType(effectiveEngineId) : null;
  const isImageEngine = inferredEngine?.category === 'image' || upscaleToolMediaType === 'image';
  const isKlingImage = isKlingImageV4EngineId(effectiveEngineId);
  const ownedPrivateOutput = requiresOwnedPrivateFalOutput(effectiveEngineId, job.visibility === 'private');
  const protectNewOutput = ownedPrivateOutput && job.status !== 'completed';
  const scheduledPrivateDelivery = Boolean(options.privateDeliveryJob) && protectNewOutput;
  if (options.privateDeliveryJob && !scheduledPrivateDelivery) return;
  if (ownedPrivateOutput && job.provider_job_id && job.provider_job_id !== requestId) return;
  if (isKlingImage && ['completed', 'failed'].includes(job.status)) return;

  let finalPayload = payload.payload ?? payload.result ?? payload.response ?? payload.data ?? null;
  if (scheduledPrivateDelivery && finalPayload && typeof finalPayload === 'object' && 'data' in finalPayload) {
    finalPayload = finalPayload.data ?? finalPayload;
  }
  let resultFailureContext: unknown = null;
  const statusInfo = normalizeStatus(payload.status, job.status, job.progress);
  let nextStatus = statusInfo.status;
  let nextProgress = statusInfo.progress;

  const media = extractMediaUrls(finalPayload);

  const providerInProgress = ['pending', 'queued', 'running', 'processing', 'in_progress'].includes(nextStatus);
  if (protectNewOutput && effectiveEngineId && job.status !== 'failed') {
    if (providerInProgress && hasProviderVideoCopyCheckpoint(job.settings_snapshot)) return;
    if (nextStatus === 'completed' && !scheduledPrivateDelivery
      && !isOwnedPrivateVideoOutput(media.videoUrl, job.user_id)) {
      await queuePrivateFalDelivery({ jobId: job.job_id, engineId: effectiveEngineId, requestId });
      return;
    }
  }

  if (!scheduledPrivateDelivery && (!finalPayload || nextStatus === 'completed') && effectiveEngineId && effectiveEngineId !== 'fal-unknown') {
    try {
      const falModel = (await resolveFalModelId(effectiveEngineId)) ?? effectiveEngineId;
      const falClient = getFalClient();
      const queue = await resolveFalJobQueue({jobId:job.job_id,engineId:effectiveEngineId,
        requestId,legacyModel:falModel},{client:falClient});
      const queueResult = await queue.result();
      finalPayload = queueResult?.data ?? finalPayload ?? queueResult ?? null;
      if (!media.videoUrl && queueResult && typeof queueResult === 'object') {
        const fallbackMedia = extractMediaUrls(queueResult);
        if (!media.videoUrl && fallbackMedia.videoUrl) {
          media.videoUrl = fallbackMedia.videoUrl;
        }
        if (!media.thumbUrl && fallbackMedia.thumbUrl) {
          media.thumbUrl = fallbackMedia.thumbUrl;
        }
      }
    } catch (error) {
      // SDK ValidationError.body contains the actual rejection; its message may
      // contain only "Unprocessable Entity". Keep it available to diagnostics.
      resultFailureContext = error;
      if (nextStatus === 'completed') {
        console.warn('[fal-webhook] Failed to fetch final result', sanitizeProviderMediaDiagnostics(error));
      }
    }
  }
  if (!media.videoUrl || !media.thumbUrl) {
    const refreshed = extractMediaUrls(finalPayload);
    if (!media.videoUrl && refreshed.videoUrl) media.videoUrl = refreshed.videoUrl;
    if (!media.thumbUrl && refreshed.thumbUrl) media.thumbUrl = refreshed.thumbUrl;
  }
  let nextVideoUrl = media.videoUrl ? normalizeMediaUrl(media.videoUrl) : null;
  let nextThumbUrl = media.thumbUrl ? normalizeMediaUrl(media.thumbUrl) : null;

  const imageOutput = isImageEngine
    ? await persistFalWebhookImageOutputs({ job, engineId: effectiveEngineId, status: nextStatus, payload, finalPayload })
    : null;
  const imageUrls = imageOutput?.urls ?? [];
  const incompleteImageSet = imageOutput?.incomplete === true;
  const heroImageUrl = imageOutput?.hero ?? null;
  if (heroImageUrl) nextThumbUrl = imageOutput?.thumb ?? nextThumbUrl ?? heroImageUrl;
  const hasImageMedia = imageUrls.length > 0;
  const providerVideoMissing = scheduledPrivateDelivery && nextStatus === 'completed' && !nextVideoUrl
    && !isOwnedPrivateVideoOutput(job.video_url, job.user_id);
  let videoMediaFacts = copiedVideoFacts, providerVideoCopyFailed = providerVideoMissing;
  let localDimensions: { width: number; height: number } | undefined;
  let providerVideoCopyDeferred = false;
  let providerVideoCopyStateJson: string | null = null;

  if (
    nextStatus === 'completed' && !scheduledPrivateDelivery &&
    (ownedPrivateOutput ? protectNewOutput && !nextVideoUrl : !nextVideoUrl || !nextThumbUrl) &&
    requestId &&
    effectiveEngineId &&
    effectiveEngineId !== 'fal-unknown'
  ) {
    try {
      const fallback = await fetchFalJobMedia({
        jobId: job.job_id,
        privateOutput: job.visibility === 'private',
        engineId: effectiveEngineId,
        providerJobId: requestId,
        userId: job.user_id,
        aspectRatio: job.aspect_ratio,
        existingThumbUrl: job.thumb_url,
        currentJobStatus: job.status,
        settingsSnapshot: job.settings_snapshot,
      });
      if (fallback.normalizedResult) {
        finalPayload = fallback.normalizedResult;
      }
      if (!nextVideoUrl && fallback.videoUrl) {
        nextVideoUrl = normalizeMediaUrl(fallback.videoUrl) ?? fallback.videoUrl;
        videoMediaFacts = fallback.videoMediaFacts;
      }
      if (!nextThumbUrl && fallback.thumbUrl) {
        nextThumbUrl = normalizeMediaUrl(fallback.thumbUrl) ?? fallback.thumbUrl;
      }
      if (fallback.copyDeferred) {
        providerVideoCopyDeferred = true;
        nextStatus = 'processing';
        nextProgress = 90;
      } else if (fallback.copyFailed) {
        providerVideoCopyFailed = true;
      }
    } catch (error) {
      console.warn('[fal-webhook] Fal media recovery failed', {
        jobId: job.job_id,
        providerJobId: requestId,
        error: sanitizeProviderMediaDiagnostics(error),
      });
    }
  }

  const { failureCode, message: rawErrorMessage } = falFailureDiagnostic(
    payload, nextStatus === 'failed', resultFailureContext ?? finalPayload, options.failureCode);
  const extractedErrorMessage = rawErrorMessage ? sanitizeProviderMediaDiagnostics(rawErrorMessage) as string : null;
  let nextMessage =
    extractedErrorMessage ??
    (nextStatus === 'failed'
      ? 'MaxVideoAI could not complete this render. Please retry in a few moments. If this keeps happening, contact support with your request ID.'
      : null);

  if (nextMessage && /^video_[A-Za-z0-9_-]+$/i.test(nextMessage)) {
    nextMessage = null;
  }
  if (incompleteImageSet) nextMessage = 'Kling Image did not return all requested images.';
  if (providerVideoCopyDeferred && !nextMessage) {
    nextMessage = PROVIDER_VIDEO_COPY_RETRY_MESSAGE;
  }

  const rawVideoSource = nextVideoUrl ?? media.videoUrl ?? job.video_url;
  if (upscaleToolMediaType === 'video' && job.status !== 'completed' && nextStatus === 'completed' && rawVideoSource) {
    const integrity = await checkUpscaleDuration(rawVideoSource, job.settings_snapshot);
    if (integrity === 'truncated') {
      await rejectTruncatedUpscale(job.job_id, requestId, rawVideoSource);
      return;
    }
  }
  let resolvedThumbUrl = protectNewOutput
    ? [nextThumbUrl, job.thumb_url].find(url => isOwnedPrivateVideoOutput(url, job.user_id)) ?? null
    : !isImageEngine && isPlaceholderThumbnail(nextThumbUrl) && !isPlaceholderThumbnail(job.thumb_url)
    ? job.thumb_url
    : nextThumbUrl ?? job.thumb_url;
  if (!resolvedThumbUrl) {
    resolvedThumbUrl = fallbackThumbnail(job.aspect_ratio);
  }
  if (
    !protectNewOutput && rawVideoSource &&
    typeof rawVideoSource === 'string' &&
    /^https?:\/\//i.test(rawVideoSource) &&
    isPlaceholderThumbnail(resolvedThumbUrl)
  ) {
    const generatedThumb = await ensureJobThumbnail({
      jobId: job.job_id,
      privateOutput: job.visibility === 'private',
      userId: job.user_id ?? undefined,
      videoUrl: rawVideoSource,
      aspectRatio: job.aspect_ratio ?? undefined,
      existingThumbUrl: resolvedThumbUrl ?? undefined,
    });
    if (generatedThumb) {
      resolvedThumbUrl = generatedThumb;
    }
  }

  let finalVideoUrl = nextVideoUrl ?? job.video_url;
  if (ownedPrivateOutput && job.status === 'completed') {
    finalVideoUrl = job.video_url;
    resolvedThumbUrl = job.thumb_url ?? fallbackThumbnail(job.aspect_ratio);
  }
  if (protectNewOutput && nextStatus !== 'completed') {
    finalVideoUrl = null;
  }
  const alreadyPrivate = ownedPrivateOutput && isOwnedPrivateVideoOutput(finalVideoUrl, job.user_id);
  if (finalVideoUrl && !isImageEngine && nextStatus === 'completed' && !alreadyPrivate
    && (!ownedPrivateOutput || protectNewOutput)) {
    const sourceBeforeCopy = finalVideoUrl;
    const strictCopyRequired = protectNewOutput ||
      shouldFailVideoJobOnProviderCopyMiss({
        provider: 'fal',
        sourceUrl: sourceBeforeCopy,
        copiedUrl: null,
        currentJobStatus: job.status,
      });
    if (strictCopyRequired && !isProviderVideoCopyRetryDue(getProviderVideoCopyState(job.settings_snapshot))) {
      providerVideoCopyDeferred = true;
      finalVideoUrl = null;
      nextStatus = 'processing';
      nextProgress = 90;
      nextMessage = PROVIDER_VIDEO_COPY_RETRY_MESSAGE;
    } else {
      const fastStartVideo = await ensureFastStartVideo({
        jobId: job.job_id,
        userId: job.user_id ?? undefined,
        ownedPrivateOutput: protectNewOutput,
        videoUrl: finalVideoUrl, onVideoMediaFacts: (facts, dimensions) => {
          videoMediaFacts = facts;
          localDimensions = dimensions;
        },
      });
      if (fastStartVideo && (!protectNewOutput || isOwnedPrivateVideoOutput(fastStartVideo, job.user_id))) {
        finalVideoUrl = fastStartVideo;
      } else if (job.status === 'completed') {
        finalVideoUrl = job.video_url;
      } else if (strictCopyRequired) {
        providerVideoCopyFailed = true;
        finalVideoUrl = null;
      }
    }
  }
  if (
    finalVideoUrl && !scheduledPrivateDelivery &&
    !isImageEngine &&
    isPlaceholderThumbnail(resolvedThumbUrl) &&
    (protectNewOutput || finalVideoUrl !== rawVideoSource)
  ) {
    const generatedThumb = await ensureJobThumbnail({
      jobId: job.job_id,
      privateOutput: job.visibility === 'private',
      userId: job.user_id ?? undefined,
      videoUrl: finalVideoUrl,
      aspectRatio: job.aspect_ratio ?? undefined,
      existingThumbUrl: resolvedThumbUrl ?? undefined,
      force: true,
    });
    if (generatedThumb) {
      resolvedThumbUrl = generatedThumb;
    }
  }
  const finalThumbUrl = resolvedThumbUrl ?? fallbackThumbnail(job.aspect_ratio);
  const finalPreviewFrame = finalThumbUrl ?? job.preview_frame;
  const isMediaMissing = !finalVideoUrl && !hasImageMedia;
  const renderIdsJson = hasImageMedia ? JSON.stringify(imageOutput?.renders ?? imageUrls) : null;
  const heroRenderId = hasImageMedia
    ? heroImageUrl ?? imageUrls[0] ?? job.hero_render_id ?? null
    : job.hero_render_id ?? null;

  if (hasImageMedia) {
    nextStatus = 'completed';
    nextProgress = 100;
    nextMessage = null;
  }

  if (providerVideoCopyFailed && job.status !== 'completed') {
    const nextCopyState = buildNextProviderVideoCopyState(job.settings_snapshot, {
      providerStatus: typeof payload.status === 'string' ? payload.status : nextStatus,
      reason: providerVideoMissing ? 'provider_video_missing' : 'provider_video_copy_failed',
    });
    providerVideoCopyStateJson = JSON.stringify(nextCopyState);
    const retryWindowStart = protectNewOutput ? nextCopyState.firstFailedAt ?? job.created_at : job.created_at;
    if (shouldRetryProviderVideoCopy({ state: nextCopyState, createdAt: String(retryWindowStart) })) {
      providerVideoCopyDeferred = true;
      providerVideoCopyFailed = false;
      nextStatus = 'processing';
      nextProgress = 90;
      nextMessage = PROVIDER_VIDEO_COPY_RETRY_MESSAGE;
    }
  }

  let forcedNoMediaFailure = false;
  if ((finalVideoUrl || hasImageMedia) && nextStatus !== 'failed') {
    nextStatus = 'completed';
    nextProgress = 100;
  } else if (nextStatus === 'completed' && isMediaMissing) {
    forcedNoMediaFailure = true;
    nextStatus = 'failed';
    nextProgress = Math.min(nextProgress, 1);
    if (!nextMessage) {
      nextMessage = 'The render finished without a usable output. Please retry or contact support with your request ID if it happens again.';
    }
  }

  if (providerVideoCopyFailed) {
    forcedNoMediaFailure = true;
    nextStatus = 'failed';
    nextProgress = Math.min(nextProgress, 1);
    nextMessage = PROVIDER_VIDEO_COPY_FAILURE_MESSAGE;
  }

  const shouldClearVideo = isImageEngine || (!finalVideoUrl && !hasImageMedia) || forcedNoMediaFailure;
  const shouldClearThumb =
    nextStatus === 'failed' &&
    (!nextThumbUrl || !resolvedThumbUrl || (resolvedThumbUrl && isPlaceholderThumbnail(resolvedThumbUrl)));

  // The stored original can require a read grant. Prefer its local copy probe when available.
  const measuredVideo = readGeneratedVideoFacts(videoMediaFacts, finalVideoUrl ?? '');
  const measuredHasAudio = measuredVideo?.hasAudio ?? (measuredVideo?.audioDurationSec != null ? true : null);
  const needsRemoteAudioProbe = !scheduledPrivateDelivery && (!job.has_audio || finalVideoUrl !== job.video_url);
  const detectedHasAudio = shouldClearVideo || isImageEngine ? false : measuredHasAudio ??
    (needsRemoteAudioProbe && finalVideoUrl ? await detectHasAudioStream(finalVideoUrl, { userId: job.user_id }) : null);

  let detectedAspectRatio: string | null = null;
  let detectedDimensions: { width: number; height: number } | null = null;
  if (!shouldClearVideo && finalVideoUrl) {
    const dimensions = localDimensions ?? (scheduledPrivateDelivery
      ? null : await detectVideoDimensions(finalVideoUrl, { userId: job.user_id }).catch(() => null));
    if (dimensions) {
      detectedDimensions = dimensions;
      detectedAspectRatio = formatAspectRatioLabel(dimensions.width, dimensions.height);
      if (detectedAspectRatio) {
        job.aspect_ratio = detectedAspectRatio;
      }
    }
  }

  if ((finalVideoUrl || hasImageMedia) && nextStatus === 'failed') {
    const providerStatus = typeof payload.status === 'string' ? payload.status.toUpperCase() : null;
    const isProviderSuccess = isCompletedFalStatus(providerStatus) || providerStatus === 'OK';
    if (isProviderSuccess || !nextMessage) {
      console.warn('[fal-webhook] overriding failed status because media is present', {
        jobId: job.job_id,
        requestId,
        providerStatus,
        previousMessage: sanitizeProviderMediaDiagnostics(nextMessage),
      });
      nextStatus = 'completed';
      nextProgress = 100;
      nextMessage = null;
    }
  }

  const messageToPersist = nextStatus === 'failed'
    ? nextMessage ?? job.message ?? 'MaxVideoAI could not complete this render. Please retry in a few moments. If this keeps happening, contact support with your request ID.'
    : nextMessage ?? null;
  const normalizedMessage = messageToPersist
    ? (nextStatus === 'failed' ? toFalFailureMessage(messageToPersist, effectiveEngineId) : messageToPersist)
        .replace(/\s+/g, ' ')
        .trim()
    : null;
  const engineIdForUpdate = effectiveEngineId && effectiveEngineId !== 'fal-unknown' ? effectiveEngineId : null;
  const engineLabelForUpdate = effectiveEngineLabel && effectiveEngineLabel !== 'fal-unknown' ? effectiveEngineLabel : null;
  const explicitAutoRefundEligibility = (() => {
    if (typeof payload.auto_refund_eligible === 'boolean') return payload.auto_refund_eligible;
    if (typeof payload.autoRefundEligible === 'boolean') return payload.autoRefundEligible;
    return null;
  })();
  const failureOrigin =
    (typeof payload.failure_origin === 'string' && payload.failure_origin.trim()) ||
    (typeof payload.failureOrigin === 'string' && payload.failureOrigin.trim()) ||
    null;
  const shouldAutoRefundFailure =
    nextStatus === 'failed'
      ? providerVideoCopyFailed || incompleteImageSet
        ? true
        : explicitAutoRefundEligibility === true
        ? true
        : explicitAutoRefundEligibility === false
          ? false
          : isFailedFalStatus(payload.status)
      : false;

  if (nextStatus === 'failed') {
    console.error('[fal-webhook] job failed', {
      jobId: job.job_id,
      requestId,
      engineId: job.engine_id,
      message: normalizedMessage,
      autoRefundEligible: shouldAutoRefundFailure,
      failureOrigin,
      falStatus: payload.status ?? null,
      hasErrorPayload: Boolean(payload.error),
      providerVideoCopyFailed,
    });
  }

  if (expectedJob && !shouldAutoRefundFailure) return;

  const persistUpdate = (executor: QueryExecutor) => executor.query<{ job_id: string }>(
    `UPDATE app_jobs
     SET status = $2,
         provider = 'fal',
         progress = $3,
         video_url = CASE WHEN $9 THEN NULL ELSE COALESCE($4, video_url) END,
         thumb_url = CASE WHEN $10 THEN NULL ELSE COALESCE($5, thumb_url) END,
         preview_frame = CASE WHEN $10 THEN NULL ELSE COALESCE($6, preview_frame) END,
         message = $7::text,
         provider_job_id = COALESCE($8::text, provider_job_id),
         provisional = FALSE,
         has_audio = CASE WHEN $9 THEN FALSE ELSE COALESCE($13, has_audio) END,
         engine_id = COALESCE($11, engine_id),
         engine_label = COALESCE($12, engine_label),
         aspect_ratio = COALESCE($14, aspect_ratio),
         render_ids = CASE WHEN $15::jsonb IS NOT NULL THEN $15::jsonb ELSE render_ids END,
         hero_render_id = CASE WHEN $16::text IS NOT NULL THEN $16::text ELSE hero_render_id END,
         settings_snapshot = CASE
           WHEN $24::jsonb IS NOT NULL
             THEN jsonb_set(COALESCE(settings_snapshot, '{}'::jsonb), '{providerFailure}', $24::jsonb, true)
           WHEN $17::jsonb IS NOT NULL AND $14::text IS NOT NULL
             THEN jsonb_set(jsonb_set(COALESCE(settings_snapshot, '{}'::jsonb), '{providerVideoCopy}', $17::jsonb, true), '{core,aspectRatio}', to_jsonb($14::text), true)
           WHEN $17::jsonb IS NOT NULL
             THEN jsonb_set(COALESCE(settings_snapshot, '{}'::jsonb), '{providerVideoCopy}', $17::jsonb, true)
           WHEN $14::text IS NOT NULL
             THEN jsonb_set(COALESCE(settings_snapshot, '{}'::jsonb), '{core,aspectRatio}', to_jsonb($14::text), true)
           ELSE settings_snapshot
         END,
         updated_at = NOW()
     WHERE job_id = $1
       ${isKlingImage ? "AND status NOT IN ('completed','failed') AND (provider_job_id IS NULL OR provider_job_id = $8)" : ''}
       AND (NOT $18::boolean OR status IS DISTINCT FROM 'completed')
       AND (NOT $19::boolean OR video_url IS NOT DISTINCT FROM $20::text)
       AND (NOT $19::boolean OR (
         provider_job_id IS NOT DISTINCT FROM $21::text AND COALESCE(provider, 'fal') = 'fal'
         AND visibility = 'private' AND user_id::text IS NOT DISTINCT FROM $22::text
       ))
       AND (NOT $23::boolean OR jsonb_typeof(settings_snapshot->'providerVideoCopy') IS DISTINCT FROM 'object')
       AND NOT (status = 'completed' AND $2 <> 'completed')
       AND NOT (status = 'failed' AND $2 IN ('pending','queued','running','processing'))
     RETURNING job_id`,
    [
      job.job_id,
      nextStatus,
      nextProgress,
      finalVideoUrl ?? null,
      finalThumbUrl ?? null,
      finalPreviewFrame ?? null,
      normalizedMessage,
      requestId,
      shouldClearVideo,
      shouldClearThumb,
      engineIdForUpdate,
      engineLabelForUpdate,
      detectedHasAudio,
      detectedAspectRatio,
      renderIdsJson,
      heroRenderId,
      providerVideoCopyStateJson,
      protectNewOutput,
      ownedPrivateOutput,
      job.video_url,
      job.provider_job_id,
      job.user_id,
      ownedPrivateOutput && providerInProgress,
      nextStatus === 'failed' && failureCode ? JSON.stringify({ failureCode }) : null,
    ]
  );
  const applied = shouldAutoRefundFailure
    ? await withWalletFailureSettlement(job.job_id, {
        engineLabel: engineLabelForUpdate ?? job.engine_label ?? job.engine_id,
        providerJobId: requestId, failureMessage: normalizedMessage, failureOrigin,
        expectedFalRequest: expectedJob ? { requestId, engineId: expectedJob.engineId } : undefined,
      }, persistUpdate)
    : await persistUpdate({ query });
  if ((boundJob || ownedPrivateOutput) && !applied.length) return;
  await syncProviderAttemptTerminalStatus({ publicJobId: job.job_id, provider: 'fal', providerJobId: requestId });
  if (!applied.length) return;

  await upsertLegacyJobOutputs({
    job_id: job.job_id,
    user_id: job.user_id,
    surface: isImageEngine ? 'image' : 'video',
    video_url: shouldClearVideo ? null : finalVideoUrl ?? job.video_url,
    video_media_facts: measuredVideo,
    audio_url: null,
    thumb_url: shouldClearThumb ? null : finalThumbUrl ?? job.thumb_url,
    preview_frame: shouldClearThumb ? null : finalPreviewFrame ?? job.preview_frame,
    preview_video_url: job.preview_video_url,
    video_width: detectedDimensions?.width ?? null,
    video_height: detectedDimensions?.height ?? null,
    render_ids: renderIdsJson ? JSON.parse(renderIdsJson) : job.render_ids,
    duration_sec: job.duration_sec,
    status: nextStatus,
  }).catch((error) => {
    console.warn('[fal-webhook] failed to persist job outputs', { jobId: job.job_id }, error);
  });

  if (nextStatus === 'completed' && finalVideoUrl && !isImageEngine) {
    await Promise.allSettled([
      ...(scheduledPrivateDelivery && isPlaceholderThumbnail(finalThumbUrl)
        ? [persistPrivateFalVideoThumbnail({ jobId: job.job_id, videoUrl: finalVideoUrl, userId: job.user_id,
          aspectRatio: job.aspect_ratio, thumbUrl: finalThumbUrl })] : []),
      generateAndPersistJobPreviewVideo({
        jobId: job.job_id,
        privateOutput: job.visibility === 'private',
        userId: job.user_id ?? undefined,
        videoUrl: finalVideoUrl,
        existingPreviewVideoUrl: job.preview_video_url,
      }),
      generateAndPersistJobKeyframes({
        jobId: job.job_id,
        privateOutput: job.visibility === 'private',
        userId: job.user_id ?? undefined,
        videoUrl: finalVideoUrl,
        durationSec: job.duration_sec,
        existingKeyframeUrls: job.keyframe_urls,
      }),
    ]);
  }

  console.info('[fal-webhook] lifecycle update', {
    at: new Date().toISOString(),
    jobId: job.job_id,
    providerJobId: requestId,
    previousStatus: job.status,
    nextStatus,
    previousProgress: job.progress,
    nextProgress,
    video: buildSafeProviderMediaLog(finalVideoUrl),
    thumb: buildSafeProviderMediaLog(finalThumbUrl),
    providerVideoCopyFailed,
    providerVideoCopyDeferred,
    imageCount: hasImageMedia ? imageUrls.length : 0,
    message: normalizedMessage ?? null,
    falStatus: payload.status ?? null,
    falError: extractedErrorMessage ?? null,
    hasResult: Boolean(payload.result),
    hasResponse: Boolean(payload.response),
    hasData: Boolean(payload.data),
  });

  const normalizedLogStatus = normalizeFalQueueLogStatus(nextStatus ?? statusInfo.status ?? payload.status);
  try {
    await query(
      `INSERT INTO fal_queue_log (job_id, provider, provider_job_id, engine_id, status, payload)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb)`,
      [
        job.job_id,
        'fal',
        requestId,
        effectiveEngineId ?? job.engine_id ?? 'fal-unknown',
        normalizedLogStatus,
        JSON.stringify({
          at: new Date().toISOString(),
          falStatus: payload.status ?? null,
          appStatus: nextStatus ?? statusInfo.status ?? null,
          message: normalizedMessage ?? null,
          missingMedia: forcedNoMediaFailure || undefined,
        }),
      ]
    );
  } catch (logError) {
    console.warn('[fal-webhook] failed to record Fal lifecycle log', { jobId: job.job_id, providerJobId: requestId }, logError);
  }

  if (forcedNoMediaFailure) {
    console.warn('[fal-webhook] Fal reported completion without media', {
      jobId: job.job_id,
      providerJobId: requestId,
    });
    try {
      await query(
        `INSERT INTO fal_queue_log (job_id, provider, provider_job_id, engine_id, status, payload)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb)`
        , [
          job.job_id,
          'fal',
          requestId,
          effectiveEngineId ?? job.engine_id ?? 'fal-unknown',
          'manual:no-media',
          JSON.stringify({
            at: new Date().toISOString(),
            note: 'Fal reported completion without returning media.',
          }),
        ]
      );
    } catch (noMediaLogError) {
      console.warn('[fal-webhook] failed to record no-media log', { jobId: job.job_id, providerJobId: requestId }, noMediaLogError);
    }
  }
  await captureCompletedFalDraftCache(job,nextStatus);
}
