import { normalizeEngineId } from '@/lib/engine-alias';
import { isHappyWanGalleryReviewWatchPath } from '@/lib/happywan-gallery-review-paths';
import { galleryWatchPath } from '@/lib/examples/gallery-watch-path';
import { buildVideoWatchPath } from '@/lib/video-seo-canonical';
import type { GalleryVideo } from '@/server/videos';

export type CompareGalleryVideo = {
  id: string; href: string; engineLabel: string; poster: string; video: string; preview: string | null;
  duration: number;
  hoverPreview?: string;
};

/** Model identity is checked even when a public playlist contains a sibling. */
export function selectCompareGalleryVideos(videos: GalleryVideo[], modelSlug: string, engineId: string, limit: 3 | 4 = 3): CompareGalleryVideo[] {
  const allowed = new Set([modelSlug, engineId].map(id => normalizeEngineId(id) ?? id));
  const seen = new Set<string>();
  const eligible = videos.filter(video => {
    const id = normalizeEngineId(video.engineId) ?? video.engineId;
    const href = buildVideoWatchPath(video.id);
    const reviewed = video.visibility === 'private' && !video.indexable
      && video.previewReviewHref === href && isHappyWanGalleryReviewWatchPath(href);
    const publicWatchable = video.visibility === 'public' && video.indexable;
    if (!allowed.has(id) || (!publicWatchable && !reviewed) || !video.videoUrl || !video.thumbUrl || seen.has(video.id)) return false;
    seen.add(video.id);
    return true;
  });
  const selected = eligible.slice(0, 3);
  if (limit === 4 && eligible.length > 3) {
    // The scorecard's tall crop suits portrait clips. Keep the opening order intact.
    selected.push(eligible.slice(3).find(video => video.aspectRatio === '9:16') ?? eligible[3]);
  }
  return selected.map(video => {
    const href = video.visibility === 'private' ? buildVideoWatchPath(video.id) : galleryWatchPath(video.id);
    const original = video.videoUrl!;
    const poster = video.thumbUrl!;
    return {
      id: video.id, href, engineLabel: video.engineLabel, poster, video: original, preview: video.previewVideoUrl ?? null,
      duration: video.durationSec,
      ...(video.hoverPreviewVideoUrl ? { hoverPreview: video.hoverPreviewVideoUrl } : {}),
    };
  });
}
