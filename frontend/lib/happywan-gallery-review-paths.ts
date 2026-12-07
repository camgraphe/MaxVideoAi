export const HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX = '/video/review/happywan/';
export const HAPPYWAN_GALLERY_REVIEW_MEDIA_PREFIX = '/api/preview-media/happywan/gallery/';

export function isHappyWanGalleryReviewWatchPath(path: string) {
  return path.startsWith(HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX)
    && /^hwr_[a-f0-9]{32}$/.test(path.slice(HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX.length));
}

export function isHappyWanGalleryReviewPoster(path?: string | null) {
  return Boolean(path && /^\/api\/preview-media\/happywan\/gallery\/hwr_[a-f0-9]{32}\/poster$/.test(path));
}
