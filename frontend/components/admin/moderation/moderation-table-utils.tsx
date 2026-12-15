import { JOB_STATUS_SETS } from '@/lib/job-status';
import { PRIMARY_MODERATION_FILTERS, TOOL_MODERATION_FILTERS } from '@/lib/admin/moderation-filters';
import type { ReactNode } from 'react';
import { normalizeMediaUrl } from '@/lib/media';
import { isOptimizablePublicMediaUrl } from '@/lib/media-helpers';
import type {
  ModerationBucket,
  ModerationVideo,
  PublicationState,
} from '@/components/admin/moderation/moderation-types';

const FAILURE_STATES = new Set(['failed', 'error', 'errored', 'cancelled', 'canceled', 'aborted']);

export const BUCKET_OPTIONS: Array<{ id: ModerationBucket; label: string; helper: string }> = [
  { id: 'not-published', label: 'Non publié', helper: 'Créations privées ou non indexées' },
  { id: 'published', label: 'Publié', helper: 'Créations publiques et indexables' },
  { id: 'all', label: 'Tout', helper: 'Toutes les créations visibles en modération' },
];

export const SURFACE_OPTIONS = PRIMARY_MODERATION_FILTERS;
export const TOOL_SURFACE_OPTIONS = TOOL_MODERATION_FILTERS;

export function getModerationPreviewUrls(video: Pick<ModerationVideo, 'videoUrl' | 'thumbUrl' | 'originalUrl'>) {
  const normalize = (url?: string) => url ? url.includes('?') ? url : normalizeMediaUrl(url) ?? url : undefined;
  const mediaUrl = normalize(video.videoUrl);
  const originalUrl = normalize(video.originalUrl) ?? mediaUrl;
  const thumbUrl = normalize(video.thumbUrl);
  // Tool GIF exports are stored in video_url, but require an image element.
  const animatedImageUrl = mediaUrl && /\.gif$/i.test(mediaUrl.split(/[?#]/, 1)[0]) ? mediaUrl : undefined;
  return { originalUrl, thumbUrl, animatedImageUrl, videoUrl: animatedImageUrl ? undefined : mediaUrl,
    unoptimizedThumbnail: Boolean(thumbUrl && !isOptimizablePublicMediaUrl(thumbUrl)) };
}

export function compareChronologically(
  a: Pick<ModerationVideo, 'createdAt' | 'id'>,
  b: Pick<ModerationVideo, 'createdAt' | 'id'>
) {
  const aTime = Number.isNaN(Date.parse(a.createdAt)) ? 0 : Date.parse(a.createdAt);
  const bTime = Number.isNaN(Date.parse(b.createdAt)) ? 0 : Date.parse(b.createdAt);
  if (aTime !== bTime) {
    return bTime - aTime;
  }
  return b.id.localeCompare(a.id);
}

export function formatDate(value?: string | null) {
  if (!value) return '—';
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit',
      timeZone: 'Europe/Paris',
    }).format(new Date(value));
  } catch {
    return value;
  }
}

export function isFailedVideo(video: Pick<ModerationVideo, 'status'>) {
  const normalized = video.status?.trim().toLowerCase() ?? '';
  return FAILURE_STATES.has(normalized);
}

export function reviewWaiting(video: Pick<ModerationVideo, 'status'>) {
  return JOB_STATUS_SETS.pending.has(video.status?.trim().toLowerCase() ?? '');
}

export function resolvePublicationState(video: Pick<ModerationVideo, 'visibility' | 'indexable'>): PublicationState {
  if (video.visibility === 'public' && video.indexable) {
    return 'published';
  }
  if (video.visibility === 'private' && !video.indexable) {
    return 'private';
  }
  return 'legacy-mismatch';
}

export function getPublicationLabel(video: Pick<ModerationVideo, 'visibility' | 'isPublishedOnSite'>) {
  if (video.isPublishedOnSite) return 'Publié';
  if (video.visibility === 'private') return 'Privé';
  return 'Non publié';
}

export function matchesBucket(
  video: Pick<ModerationVideo, 'status' | 'visibility' | 'isPublishedOnSite'>,
  bucket: ModerationBucket
) {
  if (isFailedVideo(video)) return false;
  if (bucket === 'all') return true;
  if (bucket === 'published') return video.isPublishedOnSite;
  return !video.isPublishedOnSite;
}

export function PublicationPill({ state }: { state: PublicationState }) {
  const className =
    state === 'published'
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700'
      : 'border-warning-border/60 bg-warning-bg/20 text-warning';

  const label =
    state === 'published'
      ? 'Publié'
      : state === 'private'
        ? 'Privé'
        : 'Non publié';

  return <span className={`inline-flex rounded-full border px-2 py-1 text-[11px] font-semibold ${className}`}>{label}</span>;
}

export function StatePill({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'ok' | 'warn' | 'neutral';
}) {
  const className =
    tone === 'ok'
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700'
      : tone === 'warn'
        ? 'border-warning-border/60 bg-warning-bg/20 text-warning'
        : 'border-border bg-bg text-text-secondary';

  return <span className={`inline-flex rounded-full border px-2 py-1 text-[11px] font-semibold ${className}`}>{children}</span>;
}
