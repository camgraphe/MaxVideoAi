import publicProofs from '@/config/model-cinematic-public-proofs.json';
import type { AppLocale } from '@/i18n/locales';
import { HAPPYWAN_GALLERY_REVIEW_MEDIA_PREFIX, HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX, isHappyWanGalleryReviewWatchPath } from '@/lib/happywan-gallery-review-paths';
import { EXAMPLE_OPENING_RATIO_TOLERANCE, getAspectRatioFromDimensions, getAspectRatioNumber, parseAspectRatio } from '@/lib/aspect';
import { HAPPYWAN_ASPECT_RATIOS, isHappyWanEngineId, type HappyWanEngineId } from '@/lib/happywan';
import { getHappyWanPublicWatchIdentity } from '@/lib/happywan-public-watch-identities';
import { deriveShortPromptLabel } from '@/lib/image-alt';
import { REVIEWED_HAPPYWAN_EXAMPLE } from '@/lib/marketing-media';
import { isStablePublicMediaUrl, normalizeMediaUrl } from '@/lib/media';
import { findGalleryVideoPreset } from '@/lib/video/gallery-presets';
import { buildVideoWatchPath } from '@/lib/video-seo-canonical';
import { listExampleFamilyPage, type GalleryVideo } from '@/server/videos';
import { readHappyWanReviewFamilyPage } from '@/server/happywan-gallery-review';
import type { CinematicGalleryItem } from './model-page-cinematic-gallery';

const featuredIds = new Set([REVIEWED_HAPPYWAN_EXAMPLE.videoId, ...publicProofs
  .filter(proof => isHappyWanEngineId(proof.modelSlug))
  .map(proof => proof.exampleVideoId)]);

/** Family selections keep the featured films in their existing placements. */
export function buildHappyWanFamilyExampleItems(videos: GalleryVideo[], modelSlug: HappyWanEngineId, locale: AppLocale): CinematicGalleryItem[] {
  return videos.flatMap(video => {
    if (!isHappyWanEngineId(video.engineId) || video.engineId === modelSlug || featuredIds.has(video.id)) return [];
    const posterUrl = normalizeMediaUrl(video.thumbUrl);
    const videoUrl = normalizeMediaUrl(video.videoUrl);
    if (!posterUrl || !videoUrl) return [];

    const reviewHref = video.previewReviewHref;
    if (reviewHref) {
      const prefix = HAPPYWAN_GALLERY_REVIEW_MEDIA_PREFIX + video.id;
      if (video.visibility !== 'private' || video.indexable || !isHappyWanGalleryReviewWatchPath(reviewHref)
        || reviewHref !== HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX + video.id
        || posterUrl !== prefix + '/poster' || videoUrl !== prefix + '/original') return [];
    } else if (video.visibility !== 'public' || !video.indexable
      || !isStablePublicMediaUrl(posterUrl) || !isStablePublicMediaUrl(videoUrl)) {
      return [];
    }

    const preset = reviewHref ? null : findGalleryVideoPreset(video.engineId, video.prompt);
    const releaseTitle = getHappyWanPublicWatchIdentity(video.id)?.title;
    const title = reviewHref ? video.promptExcerpt : releaseTitle ?? preset?.title ?? deriveShortPromptLabel(video.promptExcerpt, locale);
    const duration = video.durationSec > 0 ? video.durationSec + (locale === 'en' ? 's' : ' s') : null;
    const frame = getAspectRatioFromDimensions(video.outputWidth, video.outputHeight) ?? parseAspectRatio(video.aspectRatio);
    const aspectRatio = frame ? HAPPYWAN_ASPECT_RATIOS.find(ratio =>
      Math.abs(frame.width / frame.height / getAspectRatioNumber(ratio, NaN) - 1) <= EXAMPLE_OPENING_RATIO_TOLERANCE
    ) ?? `${frame.width}:${frame.height}` : null;
    return [{
      id: video.id,
      title,
      alt: title,
      posterUrl,
      videoUrl,
      hasAudio: video.hasAudio,
      href: reviewHref ?? buildVideoWatchPath(video.id),
      aspectRatio,
      metadata: [video.engineLabel, duration, aspectRatio].filter(Boolean).join(' · '),
    }];
  }).slice(0, 3);
}

export async function loadCinematicFamilyExamples(modelSlug: HappyWanEngineId, locale: AppLocale) {
  try {
    const page = await readHappyWanReviewFamilyPage('happywan', 'playlist', 24, 0)
      ?? await listExampleFamilyPage('happywan', { sort: 'playlist', limit: 24 });
    return buildHappyWanFamilyExampleItems(page.items, modelSlug, locale);
  } catch {
    console.warn('[model-examples] HappyWan family selection unavailable');
    return [];
  }
}
