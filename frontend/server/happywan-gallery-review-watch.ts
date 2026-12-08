import { HAPPYWAN_GALLERY_REVIEW_MEDIA_PREFIX, HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX, isHappyWanGalleryReviewId } from '@/lib/happywan-gallery-review-paths';
import type { ExampleWatchDetail } from '@/lib/example-watch-detail';
import { getLocalizedModeLabel } from '@/lib/ltx-localization';
import { canReadHappyWanGalleryReview, findHappyWanReviewClip } from './happywan-gallery-review';

/** An exact preview request uses the standard reader DTO with the recorded facts only. */
export async function readHappyWanReviewWatch(id: string, request?: Request): Promise<ExampleWatchDetail | null> {
  if (!isHappyWanGalleryReviewId(id) || !await canReadHappyWanGalleryReview(request)) return null;
  const clip = await findHappyWanReviewClip(id, { includeRecording: true });
  if (!clip) return null;

  const { video } = clip;
  const media = HAPPYWAN_GALLERY_REVIEW_MEDIA_PREFIX + id;
  const width = video.outputWidth;
  const height = video.outputHeight;
  const aspectRatio = video.aspectRatio ?? (width && height ? `${width}:${height}` : '16:9');
  return {
    id,
    privatePreview: true,
    title: video.promptExcerpt || video.engineLabel,
    prompt: video.prompt,
    videoUrl: `${media}/original`,
    posterUrl: `${media}/poster`,
    engineLabel: video.engineLabel,
    watchHref: HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX + id,
    modelHref: `/models/${video.engineId}`,
    recreateHref: null,
    aspectRatio,
    durationSec: video.durationSec,
    hasAudio: video.hasAudio,
    historicalCost: null,
    scenario: null,
    quotes: [],
    references: [],
    context: {
      intro: '', visualContext: null, negativePrompt: null, createdAt: video.createdAt,
      details: [
        ...(video.generationMode ? [{ key: 'mode', label: 'Mode', value: getLocalizedModeLabel(video.generationMode) }] : []),
        ...(video.requestedResolution ? [{ key: 'resolution', label: 'Resolution', value: video.requestedResolution }] : []),
        ...(width && height ? [{ key: 'dimensions', label: 'Dimensions', value: `${width} × ${height}` }] : []),
      ],
      controls: [], highlights: [], notes: [], engineDescription: '', engineBadges: [], compareLinks: [], keyframes: null,
    },
  };
}
