export const QUICK_TOOL_ART = {
  'upscale-image': '/assets/tools/catalogue/upscale-image.webp',
  'upscale-video': '/assets/tools/catalogue/upscale-video.webp',
  'background-removal': '/assets/tools/catalogue/background-removal-slate.webp',
  'restore-video': '/assets/tools/catalogue/restore-video.webp',
  denoise: '/assets/tools/catalogue/denoise.webp',
  'video-focus-fix': '/assets/tools/creator-art/video-focus-fix-640.webp',
  'fix-blur': '/assets/tools/catalogue/fix-blur.webp',
  'smooth-motion': '/assets/tools/catalogue/smooth-motion.webp',
} as const;

// These two illustrations are the original source for a movable digital loupe.
// No processed image or demonstration of a provider output is implied.
export const UPSCALE_INSPECTOR_ART = {
  image: '/assets/tools/atelier-v1/tide-04.webp',
  video: '/assets/tools/atelier-v1/tide-03.webp',
} as const;

export const WORKSHOP_ART = {
  'character-builder': '/assets/tools/catalogue/workshop-character-builder.webp',
  storyboard: '/assets/studio/starters/storyboard-to-video.webp',
  angle: '/assets/tools/catalogue/workshop-angle.webp',
} as const;

export type QuickToolArtId = keyof typeof QUICK_TOOL_ART;

export function isQuickToolArtId(value: string): value is QuickToolArtId {
  return value in QUICK_TOOL_ART;
}

/** One cover per workspace destination, also used in the public tool guide. */
const toolTiles = new Map<string, string>([
  ...Object.entries(WORKSHOP_ART),
  ['storyboard', '/assets/tools/atelier-v1/tide-01.webp'],
  ['recast', '/assets/tools/atelier-v1/encore.webp'],
  ...Object.entries(QUICK_TOOL_ART),
  ['upscale', QUICK_TOOL_ART['upscale-image']],
  ['video-restoration', QUICK_TOOL_ART['restore-video']],
  ...['subtitles', 'lip-sync', 'motion-transfer', 'product-photo-editor', 'product-video-editor']
    .map((id): [string, string] => [id, `/assets/tools/creator-art/${id}-640.webp`]),
]);

export function getToolArtwork(id: string) {
  return toolTiles.get(id);
}
