import { storyboardGridFromSize, visualBoardSize, type GridCount, type StoryboardLayout } from '@/lib/storyboard-grid';
import { GPT_IMAGE_26_PRESET_SIZES, validateGptImage26Dimensions } from '@/lib/image/gptImage26Dimensions';
import { STORYBOARD_HD_LANDSCAPE, STORYBOARD_HD_PORTRAIT } from '@/lib/storyboard-pricing';

export type StoryboardFrameCount = GridCount;
export type StoryboardLengthPresetId = 'short' | 'medium' | 'long';
export type StoryboardOrientation = 'landscape' | 'portrait';
export type StoryboardTier = 'hd' | '4k' | 'ultra';

export type StoryboardLengthPreset = {
  id: StoryboardLengthPresetId;
  label: string;
  durationSec: 6 | 10 | 15;
  frameCount: StoryboardFrameCount;
  helper: string;
  templatePath: string;
};

export type StoryboardImageSize = {
  width: number;
  height: number;
};

export type StoryboardOutputConfig = {
  resolution: string;
  customImageSize: StoryboardImageSize | null;
  quality: 'medium' | 'high';
};

export const STORYBOARD_ORIENTATION_OPTIONS: StoryboardOrientation[] = ['landscape', 'portrait'];
export const STORYBOARD_TIER_OPTIONS: StoryboardTier[] = ['hd', '4k', 'ultra'];
export const DEFAULT_STORYBOARD_TIER: StoryboardTier = '4k';
export const STORYBOARD_PANEL_METADATA_FIELDS = ['Shot type', 'Camera', 'Action', 'Dialogue'] as const;
export const STORYBOARD_THUMBNAIL_ASPECT_LABELS: Record<StoryboardOrientation, string> = {
  landscape: '16:9',
  portrait: '9:16',
} as const;

export const STORYBOARD_TEMPLATE_SIZES: Record<StoryboardOrientation, StoryboardImageSize> = {
  landscape: {
    width: 1600,
    height: 1000,
  },
  portrait: {
    width: 1000,
    height: 1600,
  },
} as const;

export const STORYBOARD_OUTPUT_CONFIG: Record<StoryboardTier, Record<StoryboardOrientation, StoryboardOutputConfig>> = {
  hd: {
    landscape: {
      resolution: STORYBOARD_HD_LANDSCAPE,
      customImageSize: null,
      quality: 'medium',
    },
    portrait: {
      resolution: STORYBOARD_HD_PORTRAIT,
      customImageSize: null,
      quality: 'medium',
    },
  },
  '4k': {
    landscape: {
      resolution: '3840x2160',
      customImageSize: null,
      quality: 'medium',
    },
    portrait: {
      resolution: '2160x3840',
      customImageSize: null,
      quality: 'medium',
    },
  },
  ultra: {
    landscape: {
      resolution: '3840x2160',
      customImageSize: null,
      quality: 'high',
    },
    portrait: {
      resolution: '2160x3840',
      customImageSize: null,
      quality: 'high',
    },
  },
} as const;

export const STORYBOARD_EDIT_OUTPUT_CONFIG: StoryboardOutputConfig = {
  resolution: 'auto',
  customImageSize: null,
  quality: 'medium',
} as const;

export const STORYBOARD_LENGTH_PRESETS: StoryboardLengthPreset[] = [
  {
    id: 'short',
    label: 'Short',
    durationSec: 6,
    frameCount: 4,
    helper: '6s · 4 shots',
    templatePath: '/storyboard/templates/storyboard-template-4.png',
  },
  {
    id: 'medium',
    label: 'Medium',
    durationSec: 10,
    frameCount: 6,
    helper: '10s · 6 shots',
    templatePath: '/storyboard/templates/storyboard-template-6.png',
  },
  {
    id: 'long',
    label: 'Long',
    durationSec: 15,
    frameCount: 8,
    helper: '15s · 8 shots',
    templatePath: '/storyboard/templates/storyboard-template-8.png',
  },
];

export function normalizeStoryboardFrameCount(frameCount: number): StoryboardFrameCount {
  if (frameCount === 4 || frameCount === 6 || frameCount === 8) return frameCount;
  if (frameCount < 6) return 4;
  if (frameCount > 6) return 8;
  return 6;
}

export function getStoryboardLengthPreset(presetId: StoryboardLengthPresetId): StoryboardLengthPreset {
  return STORYBOARD_LENGTH_PRESETS.find((preset) => preset.id === presetId) ?? STORYBOARD_LENGTH_PRESETS[1];
}

export function getStoryboardOutputConfig(
  tier: StoryboardTier,
  orientation: StoryboardOrientation,
  layout: StoryboardLayout = 'annotated',
  count: GridCount = 6,
): StoryboardOutputConfig {
  if (layout === 'visual' && count !== 4) {
    return {
      resolution: 'custom',
      customImageSize: visualBoardSize(count, orientation === 'portrait', tier === 'hd' ? 1920 : 3840),
      quality: tier === 'ultra' ? 'high' : 'medium',
    };
  }
  return STORYBOARD_OUTPUT_CONFIG[tier]?.[orientation] ?? STORYBOARD_OUTPUT_CONFIG.hd.landscape;
}

export function storyboardImageDimensions(
  count: GridCount, orientation: StoryboardOrientation, tier: StoryboardTier,
  saved?: { width?: number | null; height?: number | null } | null,
) {
  const config = getStoryboardOutputConfig(tier, orientation, 'visual', count);
  const [w, h] = config.resolution.split('x').map(Number);
  const width = saved ? saved.width : config.customImageSize?.width ?? w;
  const height = saved ? saved.height : config.customImageSize?.height ?? h;
  if (!width || !height) return;
  const { columns, rows } = storyboardGridFromSize(count, width, height);
  if (width % columns || height % rows) return;
  return { sheet: `${width} × ${height}`, shot: `${width / columns} × ${height / rows}` };
}

export function getStoryboardEditOutputConfig(
  original?: { width?: number | null; height?: number | null }
): StoryboardOutputConfig {
  if (!original?.width || !original.height) return STORYBOARD_EDIT_OUTPUT_CONFIG;
  const size = { width: original.width, height: original.height };
  const resolution = `${size.width}x${size.height}`;
  if (resolution === '1920x1080') return STORYBOARD_OUTPUT_CONFIG.hd.landscape;
  if (resolution === '1080x1920') return STORYBOARD_OUTPUT_CONFIG.hd.portrait;
  if (!validateGptImage26Dimensions(size)) return STORYBOARD_EDIT_OUTPUT_CONFIG;
  return GPT_IMAGE_26_PRESET_SIZES.some(preset => preset === resolution)
    ? { resolution, customImageSize: null, quality: 'medium' }
    : { resolution: 'custom', customImageSize: size, quality: 'medium' };
}

export function getStoryboardTemplateSize(orientation: StoryboardOrientation, layout: StoryboardLayout, count: GridCount) {
  return layout === 'visual' ? visualBoardSize(count, orientation === 'portrait', 1536) : STORYBOARD_TEMPLATE_SIZES[orientation];
}

export function getStoryboardTemplatePath(
  frameCount: number,
  orientation: StoryboardOrientation = 'landscape',
  layout: StoryboardLayout = 'annotated',
): string {
  const normalizedFrameCount = normalizeStoryboardFrameCount(frameCount);
  const orientationSegment = orientation === 'portrait' ? '-portrait' : '';

  if (layout === 'visual') return `/storyboard/templates/storyboard-template-visual${orientationSegment}-${normalizedFrameCount}.png`;
  return `/storyboard/templates/storyboard-template${orientationSegment}-${normalizedFrameCount}.png`;
}

export function getAbsoluteStoryboardTemplateUrl(
  frameCount: number,
  orientation: StoryboardOrientation,
  origin: string,
  layout: StoryboardLayout = 'annotated',
): string {
  return new URL(getStoryboardTemplatePath(frameCount, orientation, layout), origin).toString();
}
