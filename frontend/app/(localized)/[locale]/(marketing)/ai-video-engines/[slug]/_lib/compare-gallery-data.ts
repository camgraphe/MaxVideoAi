import { normalizeEngineId } from '@/lib/engine-alias';
import { isHappyWanGalleryReviewWatchPath } from '@/lib/happywan-gallery-review-paths';
import { buildVideoWatchPath } from '@/lib/video-seo-canonical';
import type { GalleryVideo } from '@/server/videos';
import type { DiscoveryVideoDetail } from '@/components/examples/DiscoveryVideoPlayer.client';

export type CompareGalleryVideo = {
  id: string; href: string; engineLabel: string; poster: string; video: string; preview: string | null;
  duration: number;
  review?: DiscoveryVideoDetail & { engineLabel: string };
};

/** Model identity is checked even when a public playlist contains a sibling. */
export function selectCompareGalleryVideos(videos: GalleryVideo[], modelSlug: string, engineId: string): CompareGalleryVideo[] {
  const allowed = new Set([modelSlug, engineId].map(id => normalizeEngineId(id) ?? id));
  const seen = new Set<string>();
  return videos.filter(video => {
    const id = normalizeEngineId(video.engineId) ?? video.engineId;
    const reviewed = video.visibility === 'private' && !video.indexable && video.previewReviewHref && isHappyWanGalleryReviewWatchPath(video.previewReviewHref);
    const publicWatchable = video.visibility === 'public' && video.indexable;
    if (!allowed.has(id) || (!publicWatchable && !reviewed) || !video.videoUrl || !video.thumbUrl || seen.has(video.id)) return false;
    seen.add(video.id);
    return true;
  }).slice(0, 3).map(video => {
    const href = video.previewReviewHref ?? buildVideoWatchPath(video.id);
    const original = video.videoUrl!;
    const poster = video.thumbUrl!;
    const review = isHappyWanGalleryReviewWatchPath(href) ? {
      id: video.id, title: video.promptExcerpt || video.engineLabel, videoUrl: original, posterUrl: poster,
      engineLabel: video.engineLabel, durationSec: video.durationSec, hasAudio: video.hasAudio,
      aspectRatio: video.outputWidth && video.outputHeight ? `${video.outputWidth}:${video.outputHeight}` : video.aspectRatio ?? '16:9',
    } : undefined;
    return {
      id: video.id, href, engineLabel: video.engineLabel, poster, video: original, preview: video.previewVideoUrl ?? null,
      duration: video.durationSec, ...(review ? { review } : {}),
    };
  });
}
