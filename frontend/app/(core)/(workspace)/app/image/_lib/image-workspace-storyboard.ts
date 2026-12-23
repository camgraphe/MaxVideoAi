import { STORYBOARD_IMAGE_ENGINE_ID } from '@/lib/storyboard-pricing';

export const IMAGE_STORYBOARD_PRESET = {
  tool: 'storyboard',
  engineId: STORYBOARD_IMAGE_ENGINE_ID,
  mode: 't2i',
  librarySource: 'storyboard',
  prompt:
    'Create a cinematic 6-panel storyboard reference image for video. Use wide, medium, close-up, motion, detail and final shots. Keep faces, wardrobe, props, products and lighting consistent. Show one action per shot with concise camera notes below each panel. Use a clear reading order and leave the artwork free of labels, subtitles and borders.',
} as const;

export type ImageStoryboardLibrarySource = typeof IMAGE_STORYBOARD_PRESET.librarySource;
