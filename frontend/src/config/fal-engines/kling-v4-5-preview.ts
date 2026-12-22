import type { EngineCaps, EngineInputField, EngineModeUiCaps } from '../../../types/engines';
import { KLING_V45_SUPPLIER_CENTS_PER_SECOND } from '../../lib/kling-v4-5-preview-pricing';
import type { RawFalEngineEntry } from './types';

// fal's Kling 4.5 Preview OpenAPI, verified 22 December 2026. A second frame
// belongs to i2v. Neither endpoint accepts Omni references or a shot array.
export const KLING_V45_ID = 'kling-v4-5-preview';
export const KLING_V45_MODES = ['t2v', 'i2v'] as const;
export const KLING_V45_ENDPOINTS = {
  t2v: 'kling/v4.5-preview/text-to-video',
  i2v: 'kling/v4.5-preview/image-to-video',
} as const;
export const KLING_V45_DURATIONS = Array.from({ length: 43 }, (_, index) => String(index + 3));
export const KLING_V45_RESOLUTIONS = ['480p', '1080p'] as const;
export const KLING_V45_ASPECT_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9', 'auto'] as const;
export const KLING_V45_PROMPT_MAX_CHARS = 52_000;
const modes = [...KLING_V45_MODES];
const frame: Partial<EngineInputField> = {
  source: 'either', maxCount: 1, maxSizeMB: 30, modes: ['i2v'],
  imageAspectRatio: { min: 0.4, max: 2.5 },
};
const modeCaps = Object.fromEntries(modes.map((mode) => [mode, {
  modes: [mode], duration: { options: KLING_V45_DURATIONS, default: '10' },
  resolution: [...KLING_V45_RESOLUTIONS], audioToggle: false,
  aspectRatio: mode === 't2v' ? [...KLING_V45_ASPECT_RATIOS] : [],
  notes: '3–45 seconds with native sound. Describe cuts, dialogue and timing in one prompt.',
} satisfies EngineModeUiCaps]));

export const KLING_V45_ENGINE: EngineCaps = {
  id: KLING_V45_ID, label: 'Kling 4.5 Preview', provider: 'Kling by Kuaishou', version: '4.5 Preview',
  status: 'live', availability: 'available', latencyTier: 'standard', queueDepth: 0, region: 'global',
  modes, maxDurationSec: 45, resolutions: [...KLING_V45_RESOLUTIONS],
  aspectRatios: [...KLING_V45_ASPECT_RATIOS], fps: [], audio: true,
  upscale4k: false, extend: false, motionControls: false, keyframes: false, params: {},
  inputLimits: { promptMaxChars: KLING_V45_PROMPT_MAX_CHARS, promptMaxCharsSource: 'official', imageMaxMB: 30 },
  inputSchema: {
    required: [
      { id: 'prompt', type: 'text', label: 'Prompt', modes, requiredInModes: modes,
        description: 'Describe the action, cuts and sound. Up to 52,000 English characters or 22,000 other characters, weighted for mixed text.' },
      { ...frame, id: 'image_url', engineParam: 'start_image_url', type: 'image', label: 'First frame', minCount: 1, requiredInModes: ['i2v'] },
    ],
    optional: [
      { ...frame, id: 'end_image_url', type: 'image', label: 'Last frame', minCount: 0 },
      { id: 'duration', type: 'enum', label: 'Duration (seconds)', modes, values: KLING_V45_DURATIONS, default: '10', min: 3, max: 45 },
      { id: 'resolution', type: 'enum', label: 'Resolution', modes, values: [...KLING_V45_RESOLUTIONS], default: '480p' },
      { id: 'aspect_ratio', type: 'enum', label: 'Aspect ratio', modes: ['t2v'], values: [...KLING_V45_ASPECT_RATIOS], default: '16:9' },
    ],
    constraints: { ownedAssetModes: ['i2v'], minImageSidePx: 300, maxImageSizeMB: 30 },
  },
  pricingDetails: { currency: 'USD', perSecondCents: { default: KLING_V45_SUPPLIER_CENTS_PER_SECOND['480p'], byResolution: { ...KLING_V45_SUPPLIER_CENTS_PER_SECOND } } },
  updatedAt: '2026-12-22T00:00:00Z', ttlSec: 600, modeCaps, brandId: 'kling',
  providerMeta: { provider: 'kling', modelSlug: KLING_V45_ENDPOINTS.t2v },
};

export const KLING_V45_FAL_ENGINE_REGISTRY: RawFalEngineEntry[] = [{
  id: KLING_V45_ID, marketingName: 'Kling 4.5 Preview', cardTitle: 'Kling 4.5 Preview', provider: 'Kling by Kuaishou',
  brandId: 'kling', versionLabel: '4.5 Preview', availability: 'available', logoPolicy: 'logoAllowed', engine: KLING_V45_ENGINE,
  modes: modes.map(mode => ({ mode, falModelId: KLING_V45_ENDPOINTS[mode], ui: modeCaps[mode] })),
  defaultFalModelId: KLING_V45_ENDPOINTS.t2v,
  seo: {
    title: 'Kling 4.5 Preview – AI video with sound up to 45 seconds | MaxVideoAI',
    description: 'Direct a sequence from text or animate a first and optional last frame. Try a 480p draft and finish a favorite take in 1080p.',
    canonicalPath: '/models/kling-v4-5-preview',
  },
  prompts: [],
}];
