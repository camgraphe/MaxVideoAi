import { jobMediaReadAccessFields, mergeJobMediaReadAccess } from '@/lib/library-media-access';
import type { JobMediaReadAccess } from '@/lib/media-read-access';
import type { SelectedVideoPreview } from '@/lib/video-preview-group';
import type { SharedVideoPreview } from '@/lib/video-preview-group';
import type { VideoGroup } from '@/types/video-groups';
import { mergeVideoArtifactUrls } from '@/lib/generated-video-output-artifacts';

type VideoSettingsRecord = {
  schemaVersion?: unknown;
  surface?: unknown;
  engineId?: unknown;
  engineLabel?: unknown;
  prompt?: unknown;
  core?: unknown;
};

export type VideoJobPayload = JobMediaReadAccess & {
  ok?: boolean;
  error?: string;
  settingsSnapshot?: unknown;
  videoUrl?: string;
  previewVideoUrl?: string;
  playbackVideoUrl?: string;
  lastFrameUrl?: string;
  thumbUrl?: string;
  aspectRatio?: string;
  progress?: number;
  status?: string;
  pricing?: { totalCents?: number; currency?: string } | null;
  finalPriceCents?: number;
  currency?: string;
  createdAt?: string;
};

export type VideoJobMediaPatch = {
  mediaReadAccess?: JobMediaReadAccess;
  videoUrl: string | null;
  previewVideoUrl: string | null;
  playbackVideoUrl?: string;
  lastFrameUrl?: string;
  thumbUrl: string | null;
  aspectRatio?: string;
  progress?: number;
  status?: string;
};

export type RequestedJobPreview = {
  sharedVideo: SharedVideoPreview;
  selectedPreview: SelectedVideoPreview;
};

function readRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function readFiniteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

export function buildVideoJobMediaPatch(payload: VideoJobPayload): VideoJobMediaPatch | null {
  const videoUrl = typeof payload.videoUrl === 'string' && payload.videoUrl.length ? payload.videoUrl : null;
  const previewVideoUrl =
    typeof payload.previewVideoUrl === 'string' && payload.previewVideoUrl.length ? payload.previewVideoUrl : null;
  const thumbUrl = typeof payload.thumbUrl === 'string' && payload.thumbUrl.length ? payload.thumbUrl : null;
  if (!videoUrl && !thumbUrl) return null;
  return {
    videoUrl,
    mediaReadAccess: jobMediaReadAccessFields(payload),
    ...mergeVideoArtifactUrls({}, payload),
    previewVideoUrl,
    thumbUrl,
    aspectRatio: payload.aspectRatio,
    progress: payload.progress,
    status: payload.status,
  };
}

export function applyVideoJobMediaPatchToSelectedPreview(
  current: SelectedVideoPreview | null,
  jobId: string,
  patch: VideoJobMediaPatch
): SelectedVideoPreview | null {
  if (!current || (current.id !== jobId && current.localKey !== jobId)) return current;
  return {
    ...current,
    videoUrl: patch.videoUrl ?? current.videoUrl,
    mediaReadAccess: mergeJobMediaReadAccess(current, patch),
    previewVideoUrl: patch.previewVideoUrl ?? current.previewVideoUrl,
    ...mergeVideoArtifactUrls(current, patch),
    thumbUrl: patch.thumbUrl ?? current.thumbUrl,
    aspectRatio: patch.aspectRatio ?? current.aspectRatio,
    progress: typeof patch.progress === 'number' ? patch.progress : current.progress,
    status: patch.status === 'failed' ? 'failed' : patch.status === 'pending' ? 'pending' : current.status,
  };
}

export function applyVideoJobMediaPatchToCompositeOverride(
  current: VideoGroup | null,
  jobId: string,
  patch: VideoJobMediaPatch
): VideoGroup | null {
  if (!current) return current;
  let changed = false;
  const items = current.items.map((item) => {
    if (item.id !== jobId && item.jobId !== jobId) return item;
    changed = true;
    return {
      ...item,
      url: patch.videoUrl ?? item.url,
      mediaReadAccess: mergeJobMediaReadAccess({ ...item, videoUrl: item.url }, patch),
      previewUrl: patch.previewVideoUrl ?? item.previewUrl,
      ...mergeVideoArtifactUrls({ ...item, videoUrl: item.url }, patch),
      thumb: patch.thumbUrl ?? item.thumb,
      aspect: patch.aspectRatio === '9:16' || patch.aspectRatio === '1:1' ? patch.aspectRatio : item.aspect,
    };
  });
  return changed ? { ...current, items } : current;
}

export function buildRequestedJobPreview(requestedJobId: string, payload: VideoJobPayload): RequestedJobPreview | null {
  const snapshot = payload.settingsSnapshot as VideoSettingsRecord | null | undefined;
  if (snapshot?.schemaVersion !== 1 || snapshot?.surface !== 'video') return null;
  const core = readRecord(snapshot.core);
  const durationSec = readFiniteNumber(core.durationSec) ?? 0;
  const engineId = typeof snapshot.engineId === 'string' ? snapshot.engineId : 'unknown-engine';
  const engineLabel = typeof snapshot.engineLabel === 'string' ? snapshot.engineLabel : engineId;
  const prompt = typeof snapshot.prompt === 'string' ? snapshot.prompt : '';
  const patch = buildVideoJobMediaPatch(payload);
  if (!patch) return null;

  return {
    sharedVideo: {
      id: requestedJobId,
      mediaReadAccess: patch.mediaReadAccess,
      engineId,
      engineLabel,
      durationSec,
      prompt,
      thumbUrl: patch.thumbUrl ?? undefined,
      videoUrl: patch.videoUrl ?? undefined,
      previewVideoUrl: patch.previewVideoUrl ?? undefined,
      ...mergeVideoArtifactUrls({}, patch),
      aspectRatio: payload.aspectRatio ?? undefined,
      createdAt:
        typeof payload.createdAt === 'string' && payload.createdAt.length ? payload.createdAt : new Date().toISOString(),
    },
    selectedPreview: {
      id: requestedJobId,
      mediaReadAccess: patch.mediaReadAccess,
      videoUrl: patch.videoUrl ?? undefined,
      previewVideoUrl: patch.previewVideoUrl ?? undefined,
      ...mergeVideoArtifactUrls({}, patch),
      thumbUrl: patch.thumbUrl ?? undefined,
      aspectRatio: payload.aspectRatio ?? undefined,
      progress: typeof payload.progress === 'number' ? payload.progress : undefined,
      status:
        payload.status === 'failed'
          ? 'failed'
          : payload.status === 'completed'
            ? 'completed'
            : ('pending' as const),
      priceCents: payload.finalPriceCents ?? payload.pricing?.totalCents ?? undefined,
      currency: payload.currency ?? payload.pricing?.currency ?? undefined,
      prompt,
    },
  };
}
