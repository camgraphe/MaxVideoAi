import { readGeneratedVideoFacts, videoDuration } from '@/lib/generated-video-media-facts';
import { parseStoredImageRenders } from '@/lib/image-renders';
import { normalizeMediaUrl } from '@/lib/media';

export type MediaKind = 'image' | 'video' | 'audio';
export type MediaAssetSource =
  | 'upload'
  | 'saved_job_output'
  | 'storyboard'
  | 'character'
  | 'angle'
  | 'upscale'
  | 'background-removal'
  | 'import';

export type LegacyJobMediaRow = {
  job_id: string;
  user_id?: string | null;
  surface?: string | null;
  video_url?: string | null;
  video_media_facts?: unknown;
  playback_video_url?: string | null;
  last_frame?: { url: string; mimeType: 'image/jpeg'; sha256: string; sizeBytes: number; width: number; height: number } | null;
  video_width?: number | null;
  video_height?: number | null;
  audio_url?: string | null;
  thumb_url?: string | null;
  preview_frame?: string | null;
  preview_url?: string | null;
  preview_video_url?: string | null;
  render_ids?: unknown;
  duration_sec?: number | null;
  /** Canonical inherited timing, distinct from measured original media facts. */
  inherited_output_duration_sec?: number | null;
  measured_duration_sec?: number | null;
  audio_mime_type?: string | null;
  status?: string | null;
};

export type JobOutputRecord = {
  id: string;
  jobId: string;
  userId: string | null;
  kind: MediaKind;
  url: string;
  storageUrl: string | null;
  thumbUrl: string | null;
  previewUrl: string | null;
  mimeType: string | null;
  width: number | null;
  height: number | null;
  durationSec: number | null;
  position: number;
  status: string;
  metadata: Record<string, unknown>;
  createdAt?: string;
  savedAssetId?: string | null;
  isSaved?: boolean;
  jobPrompt?: string | null;
  storyboardSequence?: unknown;
  storyboardScript?: unknown;
  jobDurationSec?: number | null;
  jobAspectRatio?: string | null;
};

export type MediaAssetRecord = {
  id: string;
  publicId: string | null;
  userId: string | null;
  kind: MediaKind;
  url: string;
  thumbUrl: string | null;
  previewUrl: string | null;
  mimeType: string | null;
  width: number | null;
  height: number | null;
  sizeBytes: number | null;
  durationSec: number | null;
  source: MediaAssetSource;
  sourceJobId: string | null;
  sourceOutputId: string | null;
  status: string;
  metadata: Record<string, unknown>;
  createdAt?: string;
};

export type MediaAssetInsert = {
  id: string;
  userId: string;
  kind: MediaKind;
  url: string;
  thumbUrl: string | null;
  previewUrl: string | null;
  mimeType: string | null;
  width: number | null;
  height: number | null;
  sizeBytes: number | null;
  source: MediaAssetSource;
  sourceJobId: string | null;
  sourceOutputId: string | null;
  status: 'ready';
  metadata: Record<string, unknown>;
};

export type DbJobOutputRow = {
  id: string;
  job_id: string;
  user_id: string | null;
  kind: MediaKind;
  url: string;
  storage_url: string | null;
  thumb_url: string | null;
  preview_url: string | null;
  mime_type: string | null;
  width: number | null;
  height: number | null;
  duration_sec: number | null;
  position: number;
  status: string;
  metadata: unknown;
  created_at: string | Date;
  saved_asset_id?: string | null;
  job_prompt?: string | null;
  storyboard_sequence?: unknown;
  storyboard_script?: unknown;
  job_duration_sec?: number | null;
  job_aspect_ratio?: string | null;
};

export type DbMediaAssetRow = {
  id: string;
  public_id?: string | null;
  user_id: string | null;
  kind: MediaKind;
  url: string;
  thumb_url: string | null;
  preview_url: string | null;
  mime_type: string | null;
  width: number | null;
  height: number | null;
  size_bytes: string | number | null;
  source: MediaAssetSource | string | null;
  source_job_id: string | null;
  source_output_id: string | null;
  status: string | null;
  metadata: unknown;
  created_at: string | Date;
};

export function normalizeString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return normalizeMediaUrl(trimmed) ?? trimmed;
}

function normalizeInteger(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const rounded = Math.round(value);
  return rounded > 0 ? rounded : null;
}

function normalizePositiveNumber(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  return value;
}

function normalizeTimestamp(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : value;
}

export function normalizeMetadata(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

export function inferMimeFromUrl(url: string, kind: MediaKind, fallback?: string | null): string {
  if (fallback && fallback.trim()) return fallback.trim();
  const clean = url.split('?')[0]?.toLowerCase() ?? '';
  if (kind === 'video') {
    if (clean.endsWith('.webm')) return 'video/webm';
    if (clean.endsWith('.mov')) return 'video/quicktime';
    return 'video/mp4';
  }
  if (kind === 'audio') {
    if (clean.endsWith('.wav')) return 'audio/wav';
    if (clean.endsWith('.ogg')) return 'audio/ogg';
    if (clean.endsWith('.m4a')) return 'audio/mp4';
    return 'audio/mpeg';
  }
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.gif')) return 'image/gif';
  return 'image/png';
}

function outputId(jobId: string, kind: MediaKind, position: number): string {
  return `${jobId}:${kind}:${position}`;
}

export function normalizeMediaAssetSource(value: unknown): MediaAssetSource {
  if (typeof value !== 'string') return 'import';
  const normalized = value.trim().toLowerCase();
  if (
    normalized === 'upload' ||
    normalized === 'storyboard' ||
    normalized === 'character' ||
    normalized === 'angle' ||
    normalized === 'upscale' ||
    normalized === 'background-removal'
  ) {
    return normalized;
  }
  if (normalized === 'generated' || normalized === 'job_output' || normalized === 'saved_job_output') {
    return 'saved_job_output';
  }
  return 'import';
}

export function mapLegacyJobRowToOutputs(row: LegacyJobMediaRow): JobOutputRecord[] {
  const jobId = row.job_id;
  const userId = row.user_id ?? null;
  const status = row.status === 'failed' ? 'failed' : 'ready';
  const outputs: JobOutputRecord[] = [];
  const thumbUrl = normalizeString(row.thumb_url) ?? normalizeString(row.preview_frame);
  const previewUrl = normalizeString(row.preview_url) ?? normalizeString(row.preview_video_url);

  const videoUrl = normalizeString(row.video_url);
  if (videoUrl) {
    outputs.push({
      id: outputId(jobId, 'video', 0),
      jobId,
      userId,
      kind: 'video',
      url: videoUrl,
      storageUrl: null,
      thumbUrl,
      previewUrl,
      mimeType: inferMimeFromUrl(videoUrl, 'video'),
      width: normalizeInteger(row.video_width),
      height: normalizeInteger(row.video_height),
      durationSec: normalizePositiveNumber(row.duration_sec),
      position: 0,
      status,
      metadata: { legacy: true, surface: row.surface ?? null,
        ...(row.playback_video_url ? { playbackVideoUrl: row.playback_video_url } : {}),
        ...(row.last_frame ? { lastFrame: row.last_frame } : {}),
        ...(normalizePositiveNumber(row.inherited_output_duration_sec) ? { inheritedOutputDurationSec: row.inherited_output_duration_sec } : {}),
        ...(readGeneratedVideoFacts(row.video_media_facts, videoUrl) ? { mediaFacts: row.video_media_facts } : {}) },
    });
  }

  if (videoUrl && row.last_frame) {
    const frame = row.last_frame;
    outputs.push({ id: outputId(jobId, 'image', 0), jobId, userId, kind: 'image', url: frame.url,
      storageUrl: frame.url, thumbUrl: null, previewUrl: null, mimeType: 'image/jpeg',
      width: frame.width, height: frame.height, durationSec: null, position: 0, status,
      metadata: { role: 'last_frame', sourceVideoUrl: videoUrl, sourceVideoOutputId: outputId(jobId, 'video', 0),
        sha256: frame.sha256, sizeBytes: frame.sizeBytes } });
  }

  const audioUrl = normalizeString(row.audio_url);
  if (audioUrl) {
    const measuredDurationSec = normalizePositiveNumber(row.measured_duration_sec);
    outputs.push({
      id: outputId(jobId, 'audio', 0),
      jobId,
      userId,
      kind: 'audio',
      url: audioUrl,
      storageUrl: null,
      thumbUrl: null,
      previewUrl: null,
      mimeType: inferMimeFromUrl(audioUrl, 'audio', row.audio_mime_type),
      width: null,
      height: null,
      durationSec: normalizePositiveNumber(row.duration_sec),
      position: 0,
      status,
      metadata: {
        legacy: true,
        surface: row.surface ?? null,
        ...(measuredDurationSec === null
          ? {}
          : { measuredDurationSec, mediaFacts: { source: 'probe', durationSec: measuredDurationSec } }),
      },
    });
  }

  parseStoredImageRenders(row.render_ids).entries.forEach((entry, index) => {
    const url = normalizeString(entry.url);
    if (!url) return;
    outputs.push({
      id: outputId(jobId, 'image', index),
      jobId,
      userId,
      kind: 'image',
      url,
      storageUrl: null,
      thumbUrl: normalizeString(entry.thumbUrl) ?? url,
      previewUrl: entry.previewUrl ?? null,
      mimeType: inferMimeFromUrl(url, 'image', entry.mimeType),
      width: normalizeInteger(entry.width),
      height: normalizeInteger(entry.height),
      durationSec: null,
      position: index,
      status,
      metadata: { legacy: true, surface: row.surface ?? null, ...(entry.imageDisplay ? { imageDisplay: entry.imageDisplay } : {}) },
    });
  });

  return outputs;
}

export function resolveLibraryAssetIdentity(params: {
  userId: string;
  kind: MediaKind;
  url: string;
  source: MediaAssetSource;
  sourceOutputId?: string | null;
}): string {
  if (params.sourceOutputId) return `output:${params.sourceOutputId}`;
  return `url:${params.userId}:${params.kind}:${params.url}`;
}

export function resolveLibraryAssetDedupeKey(params: {
  id: string;
  userId: string | null;
  kind: MediaKind;
  url: string;
  source?: MediaAssetSource | string | null;
  sourceOutputId?: string | null;
}): string {
  if (params.sourceOutputId) return `output:${params.sourceOutputId}`;
  return `url:${params.userId ?? 'anonymous'}:${params.kind}:${normalizeString(params.url) ?? params.url}`;
}

export function resolveLibraryAssetOriginDedupeKey(params: {
  userId: string | null;
  kind: MediaKind;
  url: string;
  metadata?: unknown;
}): string {
  const metadata = normalizeMetadata(params.metadata);
  const originUrl = normalizeString(metadata.originUrl) ?? normalizeString(params.url) ?? params.url;
  return `origin-url:${params.userId ?? 'anonymous'}:${params.kind}:${originUrl}`;
}

export function buildMediaAssetInsert(params: {
  userId: string;
  kind: MediaKind;
  url: string;
  thumbUrl?: string | null;
  previewUrl?: string | null;
  mimeType?: string | null;
  width?: number | null;
  height?: number | null;
  sizeBytes?: number | null;
  durationSec?: number | null;
  source?: unknown;
  sourceJobId?: string | null;
  sourceOutputId?: string | null;
  metadata?: Record<string, unknown>;
}): MediaAssetInsert {
  const source = normalizeMediaAssetSource(params.source);
  return {
    id: resolveLibraryAssetIdentity({
      userId: params.userId,
      kind: params.kind,
      url: params.url,
      source,
      sourceOutputId: params.sourceOutputId ?? null,
    }),
    userId: params.userId,
    kind: params.kind,
    url: params.url,
    thumbUrl: params.thumbUrl ?? null,
    previewUrl: params.previewUrl ?? null,
    mimeType: params.mimeType ?? inferMimeFromUrl(params.url, params.kind),
    width: params.width ?? null,
    height: params.height ?? null,
    sizeBytes: params.sizeBytes ?? null,
    source,
    sourceJobId: params.sourceJobId ?? null,
    sourceOutputId: params.sourceOutputId ?? null,
    status: 'ready',
    metadata: {
      ...(params.metadata ?? {}),
      ...(typeof params.durationSec === 'number' && Number.isFinite(params.durationSec) && params.durationSec > 0
        ? { durationSec: params.durationSec }
        : {}),
    },
  };
}

export function mapOutputRow(row: DbJobOutputRow): JobOutputRecord {
  return {
    id: row.id,
    jobId: row.job_id,
    userId: row.user_id,
    kind: row.kind,
    url: row.storage_url ?? row.url,
    storageUrl: row.storage_url,
    thumbUrl: row.thumb_url,
    previewUrl: row.preview_url,
    mimeType: row.mime_type,
    width: row.width,
    height: row.height,
    durationSec: row.kind === 'video'
      ? videoDuration(normalizeMetadata(row.metadata), row.storage_url ?? row.url,
        normalizePositiveNumber(normalizeMetadata(row.metadata).inheritedOutputDurationSec) ?? row.duration_sec) : row.duration_sec,
    position: row.position,
    status: row.status,
    metadata: normalizeMetadata(row.metadata),
    createdAt: normalizeTimestamp(row.created_at),
    savedAssetId: row.saved_asset_id ?? null,
    isSaved: Boolean(row.saved_asset_id),
    ...(row.storyboard_script ? { storyboardScript: row.storyboard_script } : {}),
    ...(row.storyboard_sequence ? { storyboardSequence: row.storyboard_sequence } : {}),
    jobPrompt: typeof row.job_prompt === 'string' ? row.job_prompt : null,
    jobDurationSec: normalizeInteger(row.job_duration_sec),
    jobAspectRatio: typeof row.job_aspect_ratio === 'string' ? row.job_aspect_ratio : null,
  };
}

export function mapAssetRow(row: DbMediaAssetRow): MediaAssetRecord {
  const metadata = normalizeMetadata(row.metadata);
  return {
    id: row.id,
    publicId: typeof row.public_id === 'string' ? row.public_id : null,
    userId: row.user_id,
    kind: row.kind,
    url: row.url,
    thumbUrl: row.thumb_url,
    previewUrl: row.preview_url,
    mimeType: row.mime_type,
    width: row.width,
    height: row.height,
    sizeBytes: typeof row.size_bytes === 'string' ? Number(row.size_bytes) : row.size_bytes,
    durationSec: row.kind === 'video' ? videoDuration(metadata, row.url, normalizePositiveNumber(metadata.durationSec))
      : normalizePositiveNumber(metadata.durationSec),
    source: normalizeMediaAssetSource(row.source),
    sourceJobId: row.source_job_id,
    sourceOutputId: row.source_output_id,
    status: row.status ?? 'ready',
    metadata,
    createdAt: normalizeTimestamp(row.created_at),
  };
}
