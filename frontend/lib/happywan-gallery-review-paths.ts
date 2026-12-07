export const HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX = '/review/happywan/';
export const HAPPYWAN_GALLERY_REVIEW_MEDIA_PREFIX = '/api/preview-media/happywan/gallery/';

export function isHappyWanGalleryReviewWatchPath(path: string) {
  return /^\/review\/happywan\/hwr_[a-f0-9]{32}$/.test(path);
}

export function isHappyWanGalleryReviewPoster(path?: string | null) {
  return Boolean(path && /^\/api\/preview-media\/happywan\/gallery\/hwr_[a-f0-9]{32}\/poster$/.test(path));
}
