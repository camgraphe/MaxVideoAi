import { parseStoredImageRenders } from '@/lib/image-renders';
import { isPlaceholderMediaUrl } from '@/lib/media';
import type { ModerationSurface } from '@/lib/admin/moderation-filters';
import { previewKind, type ReviewMedia } from '@/lib/admin/moderation-media';
import { applyOutputsToJobPayload, listJobOutputsByJobIds } from '@/server/media-library/job-outputs';
import type { JobOutputRecord } from '@/server/media-library-records';
import { resolveModerationMediaReadUrl } from './admin-moderation-media';

type Row = {
  job_id: string; user_id: string | null;
  video_url: string | null; audio_url: string | null; thumb_url: string | null; render_ids: unknown;
};

export async function moderationLibraryOutputs(ids: string[], surface: ModerationSurface) {
  // A published marketing video uses its independent editorial copy. Never replace it with a private job output.
  if (!ids.length || surface === 'video') return new Map<string, JobOutputRecord[]>();
  return listJobOutputsByJobIds(ids, { ensureSchema: false });
}

export async function projectReviewMedia(row: Row, surface: ModerationSurface, records?: JobOutputRecord[]) {
  // Retain explicit deletions. A missing historical projection may use the job's stored media.
  const owned = records?.filter(entry => entry.jobId === row.job_id && entry.userId === row.user_id
    && (entry.status === 'ready' || entry.status === 'deleted'));
  const current = applyOutputsToJobPayload({
    jobId: row.job_id, videoUrl: row.video_url, audioUrl: row.audio_url, thumbUrl: row.thumb_url,
    imageRenders: parseStoredImageRenders(row.render_ids).entries,
  }, owned);
  const grants = new Map<string, Promise<string | undefined>>();
  const read = (url?: string | null) => {
    if (!url || isPlaceholderMediaUrl(url)) return;
    let grant = grants.get(url);
    if (!grant) {
      grant = resolveModerationMediaReadUrl(url, row.user_id);
      grants.set(url, grant);
    }
    return grant;
  };
  const [videoUrl, audioUrl, thumbUrl] = await Promise.all([
    read(current.videoUrl), read(current.audioUrl), read(current.thumbUrl),
  ]);
  const media: ReviewMedia[] = [];
  if (videoUrl && surface !== 'audio' && surface !== 'image') {
    media.push({ kind: previewKind(videoUrl, 'video'), url: videoUrl, thumbUrl });
  }
  if (surface !== 'video') {
    for (const image of current.imageRenders ?? []) {
      const [url, poster, previewUrl] = await Promise.all([read(image.url), read(image.thumbUrl), read(image.previewUrl)]);
      if (url) media.push({ kind: 'image', url, thumbUrl: poster ?? previewUrl, previewUrl,
        width: image.width, height: image.height, mimeType: image.mimeType });
    }
    const audio = owned?.filter(entry => entry.kind === 'audio' && entry.status === 'ready') ?? [];
    for (const entry of audio) {
      const url = await read(entry.url);
      if (url) media.push({ kind: 'audio', url, durationSec: entry.durationSec, mimeType: entry.mimeType });
    }
    if (!audio.length && audioUrl) media.push({ kind: 'audio', url: audioUrl });
    if (!media.length && videoUrl) media.push({ kind: previewKind(videoUrl, surface === 'audio' ? 'audio' : 'image'), url: videoUrl, thumbUrl });
  }
  return { videoUrl, audioUrl, thumbUrl: thumbUrl ?? media[0]?.thumbUrl, media };
}
