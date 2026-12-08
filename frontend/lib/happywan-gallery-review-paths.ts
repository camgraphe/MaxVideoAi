export const HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX = '/video/';
export const HAPPYWAN_GALLERY_REVIEW_MEDIA_PREFIX = '/api/preview-media/happywan/gallery/';

export function isHappyWanGalleryReviewId(id: string) {
  return /^hwr_[a-f0-9]{32}$/.test(id);
}

export function isHappyWanGalleryReviewTextRemix(params: URLSearchParams) {
  return params.getAll('remix').length === 1 && params.get('remix') === '1'
    && params.getAll('mode').length === 1 && params.get('mode') === 't2v';
}

export function isHappyWanGalleryReviewWatchPath(path: string) {
  return path.startsWith(HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX)
    && isHappyWanGalleryReviewId(path.slice(HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX.length));
}

export function isHappyWanGalleryReviewPoster(path?: string | null) {
  return Boolean(path && /^\/api\/preview-media\/happywan\/gallery\/hwr_[a-f0-9]{32}\/poster$/.test(path));
}
