import { mergeJobMediaReadAccess } from '@/lib/library-media-access';
import type { JobMediaReadAccess } from '@/lib/media-read-access';
import { mergeVideoArtifactUrls } from '@/lib/generated-video-output-artifacts';
import { isStaleGenerationUpdate, mergeGenerationObservation, type GenerationObservation } from '@/lib/generation-observation';
import { isRefundedPaymentStatus } from '@/lib/gallery-retention';
import type { SelectedVideoPreview } from '@/lib/video-preview-group';
import { resolvePolledThumbUrl, type LocalRender } from './render-persistence';

export type GenerationPollStatus = JobMediaReadAccess & {
  mediaReadAccess?: JobMediaReadAccess;
  status?: LocalRender['status'] | null;
  observation?: GenerationObservation;
  etaSource?: 'observed' | 'heuristic';
  progress?: number | null;
  videoUrl?: string | null;
  previewVideoUrl?: string | null;
  playbackVideoUrl?: string | null;
  outputPreparationState?: 'active' | 'manual_review';
  lastFrameUrl?: string | null;
  thumbUrl?: string | null;
  finalPriceCents?: number | null;
  currency?: string | null;
  pricing?: LocalRender['pricingSnapshot'] | null;
  paymentStatus?: string | null;
  message?: string | null;
  failureCode?: string | null;
};

export type GenerationPollProjection = {
  status: GenerationPollStatus;
  jobId: string;
  localKey: string;
  now: number;
  targetReadyVideoUrl?: string;
  deferUntilReady: boolean;
  shouldApplyState: boolean;
  shouldKeepPolling: boolean;
  shouldStopProgressTracking: boolean;
  nextPollDelayMs: number | null;
  progressMessage?: string;
};

export function projectGenerationPollStatus({
  status,
  target,
  jobId,
  localKey,
  now,
}: {
  status: GenerationPollStatus;
  target?: LocalRender | null;
  jobId: string;
  localKey: string;
  now: number;
}): GenerationPollProjection {
  const hasVideo = Boolean(status.videoUrl);
  const shouldKeepPolling = status.outputPreparationState !== 'manual_review' && status.status !== 'failed' && (status.status !== 'completed' || !hasVideo);

  return {
    status,
    jobId,
    localKey,
    now,
    targetReadyVideoUrl: target?.readyVideoUrl,
    deferUntilReady: false,
    shouldApplyState: true,
    shouldKeepPolling,
    shouldStopProgressTracking: status.outputPreparationState === 'manual_review' || status.status === 'failed' || (status.status === 'completed' && hasVideo),
    nextPollDelayMs: shouldKeepPolling ? 15_000 : null,
    progressMessage: status.message ?? undefined,
  };
}

export function applyGenerationPollToRender(
  render: LocalRender,
  projection: GenerationPollProjection
): LocalRender {
  if (isStaleGenerationUpdate(render, projection.status)) return render;
  const nextStatus = projection.status.status ?? render.status;
  const nextPaymentStatus = projection.status.paymentStatus ?? render.paymentStatus;
  const nextFailedAt =
    nextStatus === 'failed' && isRefundedPaymentStatus(nextPaymentStatus)
      ? render.failedAt ?? projection.now
      : undefined;

  return {
    ...render,
    status: nextStatus,
    outputPreparationState: projection.status.outputPreparationState,
    observation: mergeGenerationObservation(render.observation, projection.status.observation),
    progress: projection.status.progress ?? render.progress,
    readyVideoUrl: projection.status.videoUrl ?? render.readyVideoUrl,
    videoUrl: projection.status.videoUrl ?? render.videoUrl ?? render.readyVideoUrl,
    mediaReadAccess: mergeJobMediaReadAccess(render, projection.status),
    previewVideoUrl: projection.status.previewVideoUrl ?? render.previewVideoUrl,
    ...mergeVideoArtifactUrls(render, projection.status),
    thumbUrl: resolvePolledThumbUrl(render.thumbUrl, projection.status.thumbUrl),
    priceCents: projection.status.finalPriceCents ?? projection.status.pricing?.totalCents ?? render.priceCents,
    currency: projection.status.currency ?? projection.status.pricing?.currency ?? render.currency,
    pricingSnapshot: projection.status.pricing ?? render.pricingSnapshot,
    paymentStatus: nextPaymentStatus,
    ...(projection.status.status === 'failed' && projection.status.failureCode
      ? { failureCode: projection.status.failureCode } : {}),
    message: projection.status.message ?? render.message,
    failedAt: nextFailedAt,
  };
}

export function applyGenerationPollToSelectedPreview(
  current: SelectedVideoPreview | null,
  projection: GenerationPollProjection
): SelectedVideoPreview | null {
  if (!current || (current.id !== projection.jobId && current.localKey !== projection.localKey)) {
    return current;
  }

  if (isStaleGenerationUpdate(current, projection.status)) return current;
  return {
    ...current,
    observation: mergeGenerationObservation(current.observation, projection.status.observation),
    status: projection.status.status ?? current.status,
    id: projection.jobId,
    localKey: projection.localKey,
    progress: projection.status.progress ?? current.progress,
    videoUrl: projection.status.videoUrl ?? projection.targetReadyVideoUrl ?? current.videoUrl,
    mediaReadAccess: mergeJobMediaReadAccess(current, projection.status),
    previewVideoUrl: projection.status.previewVideoUrl ?? current.previewVideoUrl,
    ...mergeVideoArtifactUrls(current, projection.status),
    thumbUrl: resolvePolledThumbUrl(current.thumbUrl, projection.status.thumbUrl),
    priceCents: projection.status.finalPriceCents ?? projection.status.pricing?.totalCents ?? current.priceCents,
    currency: projection.status.currency ?? projection.status.pricing?.currency ?? current.currency,
    etaLabel: current.etaLabel,
    etaSeconds: current.etaSeconds,
    message: projection.status.message ?? current.message,
  };
}
