import type { EngineCaps, EngineInputField, EngineModeUiCaps } from '@/types/engines';
import {
  MAGI_2_ASPECT_RATIOS, MAGI_2_DEFAULT_DURATION, MAGI_2_ID, MAGI_2_MAX_DURATION, MAGI_2_MIN_DURATION,
  MAGI_2_MODES, MAGI_2_PROMPT_LIMIT, MAGI_2_REFERENCE_LIMITS, MAGI_2_RESOLUTION, MAGI_2_SUPPLIER_CENTS_PER_SECOND,
  type Magi2Mode,
} from '../../../lib/magi-2';
import type { RawFalEngineEntry } from './types';

const frameModes: Magi2Mode[] = ['i2v', 'fl2v'];
const referenceModes: Magi2Mode[] = ['ref2v', 'v2v'];
const timedReference = { minDurationSec: 2, maxDurationSec: 30, source: 'either' } as const;
const videoReference: EngineInputField = {
  id: 'reference_video_urls', type: 'video', label: 'Reference videos', ...timedReference,
  minCount: 0, maxSizeMB: 190, slotLabelPattern: 'Video {n}',
  acceptedFileExtensions: ['mp4', 'mov'], acceptedMimeTypes: ['video/mp4', 'video/quicktime'],
};
const imageFormats = ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif', 'tiff', 'heic', 'heif'];

const inputSchema: NonNullable<EngineCaps['inputSchema']> = {
  required: [
    { id: 'prompt', type: 'text', label: 'Prompt', modes: [...MAGI_2_MODES], requiredInModes: ['t2v', 'ref2v', 'v2v'] },
    { id: 'image_url', type: 'image', label: 'First frame', modes: ['i2v'], requiredInModes: ['i2v'], minCount: 1, maxCount: 1, source: 'either' },
    { id: 'start_image_url', type: 'image', label: 'First frame', modes: ['fl2v'], requiredInModes: ['fl2v'], minCount: 1, maxCount: 1, source: 'either' },
    { id: 'end_image_url', type: 'image', label: 'Last frame', modes: ['fl2v'], requiredInModes: ['fl2v'], minCount: 1, maxCount: 1, source: 'either' },
    { id: 'video_url', type: 'video', label: 'Source video', modes: ['v2v'], requiredInModes: ['v2v'], ...timedReference,
      minCount: 1, maxCount: 1, maxSizeMB: 190, acceptedFileExtensions: ['mp4', 'mov'], acceptedMimeTypes: ['video/mp4', 'video/quicktime'] },
  ],
  optional: [
    { id: 'reference_image_urls', type: 'image', label: 'Reference images', modes: referenceModes,
      minCount: 0, maxCount: MAGI_2_REFERENCE_LIMITS.image, source: 'either', slotLabelPattern: 'Image {n}' },
    { ...videoReference, modes: ['ref2v'], maxCount: MAGI_2_REFERENCE_LIMITS.video },
    { ...videoReference, modes: ['v2v'], maxCount: MAGI_2_REFERENCE_LIMITS.video - 1 },
    { id: 'reference_audio_urls', type: 'audio', label: 'Reference audio', modes: referenceModes, ...timedReference,
      minCount: 0, maxCount: MAGI_2_REFERENCE_LIMITS.audio, maxSizeMB: 14, slotLabelPattern: 'Audio {n}',
      acceptedFileExtensions: ['wav', 'mp3'], acceptedMimeTypes: ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav'] },
    { id: 'duration', type: 'number', label: 'Duration (seconds)', modes: [...MAGI_2_MODES],
      min: MAGI_2_MIN_DURATION, max: MAGI_2_MAX_DURATION, step: 1, default: MAGI_2_DEFAULT_DURATION },
    { id: 'resolution', type: 'enum', label: 'Resolution', modes: [...MAGI_2_MODES], values: [MAGI_2_RESOLUTION], default: MAGI_2_RESOLUTION },
    { id: 'aspect_ratio', type: 'enum', label: 'Aspect ratio', modes: [...MAGI_2_MODES], values: [...MAGI_2_ASPECT_RATIOS], default: '16:9' },
    { id: 'audio', type: 'boolean', label: 'Generate audio', modes: [...MAGI_2_MODES], default: true },
    { id: 'seed', type: 'number', label: 'Seed', modes: [...MAGI_2_MODES], min: 0, max: 4294967295, step: 1 },
  ],
  constraints: {
    ownedAssetModes: [...frameModes, ...referenceModes],
    supportedFormats: imageFormats,
    maxImageSizeMB: 28,
    minImageSidePx: 16,
    maxCombinedVideoDurationSec: 30,
    maxCombinedAudioDurationSec: 30,
    atLeastOneReferenceField: ['reference_image_urls', 'reference_video_urls', 'reference_audio_urls'],
  },
};

const duration = {
  options: Array.from({ length: MAGI_2_MAX_DURATION - MAGI_2_MIN_DURATION + 1 }, (_, index) => MAGI_2_MIN_DURATION + index),
  default: MAGI_2_DEFAULT_DURATION,
};

const capsFor = (mode: Magi2Mode): EngineModeUiCaps => ({
  modes: [mode], duration, resolution: [MAGI_2_RESOLUTION], aspectRatio: [...MAGI_2_ASPECT_RATIOS], audioToggle: true,
  ...(mode !== 't2v' ? { acceptsImageFormats: imageFormats, maxUploadMB: 28 } : {}),
});

const modeCaps = Object.fromEntries(MAGI_2_MODES.map((mode) => [mode, capsFor(mode)]));
const engine: EngineCaps = {
  id: MAGI_2_ID, label: 'MAGI-2', provider: 'Sand AI', brandId: 'sand-ai',
  status: 'live', latencyTier: 'standard', queueDepth: 0, region: 'global',
  modes: [...MAGI_2_MODES], maxDurationSec: MAGI_2_MAX_DURATION, resolutions: [MAGI_2_RESOLUTION],
  aspectRatios: [...MAGI_2_ASPECT_RATIOS], fps: [], audio: true, upscale4k: false, extend: false,
  motionControls: false, keyframes: false, params: {}, inputSchema, modeCaps,
  inputLimits: { promptMaxChars: MAGI_2_PROMPT_LIMIT, promptMaxCharsSource: 'official', imageMaxMB: 28,
    videoMaxMB: 190, videoMaxDurationSec: 30 },
  pricing: { unit: 'USD/s', base: MAGI_2_SUPPLIER_CENTS_PER_SECOND / 100, currency: 'USD' },
  pricingDetails: { currency: 'USD', perSecondCents: { default: MAGI_2_SUPPLIER_CENTS_PER_SECOND } },
  updatedAt: '2026-12-10T00:00:00Z', ttlSec: 600, availability: 'available',
  providerMeta: { provider: 'sand_ai_direct', modelSlug: MAGI_2_ID },
  brandAssetPolicy: { logoAllowed: false, textOnly: true },
};

export const MAGI_2_ENGINE_REGISTRY: RawFalEngineEntry[] = [{
  id: MAGI_2_ID, marketingName: 'MAGI-2', provider: 'Sand AI', brandId: 'sand-ai',
  availability: 'available', logoPolicy: 'textOnly', engine,
  defaultFalModelId: 'sand-ai/magi-2',
  modes: MAGI_2_MODES.map((mode) => ({ mode, falModelId: 'sand-ai/magi-2', ui: capsFor(mode) })),
  seo: {
    title: 'MAGI-2 AI Video Generator | MaxVideoAI',
    description: 'Plan 4–30 second 1080p scenes with synchronized audio, opening and closing frames, or mixed media references.',
    canonicalPath: '/models/magi-2',
  },
  media: {
    videoUrl: '',
    imagePath: '/assets/models/magi-2-harbor-bell.webp',
    altText: 'Editorial illustration of a shipyard engineer about to ring a brass bell',
  },
  prompts: [],
}];
