export const BEST_FOR_REVIEWED = '2026-12-12';
// The reference guide and its directory entry were reviewed independently.
export function bestForReviewDay(slug: string) {
  return slug === 'reference-to-video' || slug === '' ? '2026-12-26' : BEST_FOR_REVIEWED;
}
export const ACADEMY_REVIEWED = '2026-12-25';

// An updated directory doesn't change the review date on unrelated lessons.
const revisedGuides = new Set([
  'camera-angle', 'remove-image-background', 'upscale-image', 'video-background', 'video-cutout',
  'video-upscale', 'video-focus', 'subtitles', 'create-character', 'use-character',
  'motion-transfer', 'lip-sync', 'storyboard',
]);

export function academyReviewDay(slug: string) {
  return revisedGuides.has(slug) ? ACADEMY_REVIEWED : '2026-12-20';
}
