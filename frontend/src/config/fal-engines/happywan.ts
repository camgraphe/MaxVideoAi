import type { EngineCaps, EngineInputField, EngineModeUiCaps } from '@/types/engines';
import {
  HAPPYWAN_ASPECT_RATIOS, HAPPYWAN_DEFAULT_DURATION_SEC, HAPPYWAN_DURATION_OPTIONS, HAPPYWAN_MAX_DURATION_SEC,
  HAPPYWAN_MIN_DURATION_SEC, HAPPYWAN_MODES, HAPPYWAN_PROMPT_MAX_CHARS, HAPPYWAN_REFERENCE_LIMITS,
  HAPPYWAN_RESOLUTIONS, HAPPYWAN_VIDEO_FPS, happyWanFalEndpoint, type HappyWanEngineId, type HappyWanMode,
} from '../../../lib/happywan';
import type { RawFalEngineEntry } from './types';

const createModes = ['t2v', 'i2v', 'ref2v'] satisfies HappyWanMode[];
const sourceModes = ['v2v', 'extend'] satisfies HappyWanMode[];
const multimodalModes = ['ref2v', ...sourceModes] satisfies HappyWanMode[];
const timedInput = { minDurationSec: HAPPYWAN_MIN_DURATION_SEC, maxDurationSec: HAPPYWAN_MAX_DURATION_SEC, source: 'either' } as const;
const referenceVideo: EngineInputField = { id: 'reference_video_urls', type: 'video', label: 'Reference videos',
  ...timedInput, minCount: 0, maxSizeMB: 100 };

const inputSchema: NonNullable<EngineCaps['inputSchema']> = {
  required: [
    { id: 'prompt', type: 'text', label: 'Prompt', modes: [...HAPPYWAN_MODES], requiredInModes: [...HAPPYWAN_MODES] },
    { id: 'video_url', type: 'video', label: 'Source video', modes: sourceModes,
      requiredInModes: sourceModes, ...timedInput, minCount: 1, maxCount: 1, maxSizeMB: 100,
      description: 'Address this clip as Video 1. Use 2–45 seconds at 24–60 fps. All input video clips can total up to 45 seconds.' },
  ],
  optional: [
    { id: 'start_image_url', type: 'image', label: 'First frame', modes: ['i2v'], minCount: 0, maxCount: 1, source: 'either' },
    { id: 'end_image_url', type: 'image', label: 'Last frame', modes: ['i2v'], minCount: 0, maxCount: 1, source: 'either' },
    { id: 'reference_image_urls', type: 'image', label: 'Reference images', modes: multimodalModes,
      minCount: 0, maxCount: HAPPYWAN_REFERENCE_LIMITS.image, source: 'either', slotLabelPattern: 'Image {n}' },
    { ...referenceVideo, modes: ['ref2v'], maxCount: HAPPYWAN_REFERENCE_LIMITS.video, slotLabelPattern: 'Video {n}',
      description: 'Each clip can be 2–45 seconds at 24–60 fps. All reference videos can total up to 45 seconds.' },
    { ...referenceVideo, modes: sourceModes, maxCount: HAPPYWAN_REFERENCE_LIMITS.video - 1,
      description: 'Additional clips begin at Video 2. Each clip can be 2–45 seconds at 24–60 fps. All input videos can total up to 45 seconds.' },
    { id: 'reference_audio_urls', type: 'audio', label: 'Reference audio', modes: multimodalModes,
      ...timedInput, minCount: 0, maxCount: HAPPYWAN_REFERENCE_LIMITS.audio, maxSizeMB: 15, slotLabelPattern: 'Audio {n}',
      acceptedFileExtensions: ['wav', 'mp3'], acceptedMimeTypes: ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave', 'audio/vnd.wave'],
      description: 'Use WAV or MP3 clips of 2–45 seconds each, totaling up to 45 seconds independently of any videos.' },
    { id: 'duration', type: 'number', label: 'Duration (seconds)', modes: [...createModes, 'extend'],
      min: HAPPYWAN_MIN_DURATION_SEC, max: HAPPYWAN_MAX_DURATION_SEC, step: 1, default: HAPPYWAN_DEFAULT_DURATION_SEC },
    { id: 'resolution', type: 'enum', label: 'Resolution', modes: [...HAPPYWAN_MODES], values: [...HAPPYWAN_RESOLUTIONS], default: '1080p' },
    { id: 'aspect_ratio', type: 'enum', label: 'Aspect ratio', modes: createModes, values: [...HAPPYWAN_ASPECT_RATIOS], default: 'auto' },
    { id: 'audio', type: 'boolean', label: 'Generate audio', modes: [...HAPPYWAN_MODES], default: true },
  ],
  constraints: {
    ownedAssetModes: [...HAPPYWAN_MODES],
    maxCombinedVideoDurationSec: HAPPYWAN_MAX_DURATION_SEC,
    maxCombinedAudioDurationSec: HAPPYWAN_MAX_DURATION_SEC,
    minimumReferenceVideoFps: HAPPYWAN_VIDEO_FPS.min,
    maximumReferenceVideoFps: HAPPYWAN_VIDEO_FPS.max,
    atLeastOneReferenceField: ['start_image_url', 'end_image_url', 'reference_image_urls', 'reference_video_urls', 'reference_audio_urls'],
  },
};

const modeCaps = Object.fromEntries(HAPPYWAN_MODES.map((mode) => [mode, {
  modes: [mode],
  resolution: [...HAPPYWAN_RESOLUTIONS],
  audioToggle: true,
  ...(mode === 'v2v' ? { durationPolicy: 'source_video' }
    : { duration: { options: HAPPYWAN_DURATION_OPTIONS, default: HAPPYWAN_DEFAULT_DURATION_SEC } }),
  ...(mode === 'extend' ? { extensionOutput: 'continuation' } : {}),
  ...(mode === 't2v' || mode === 'i2v' || mode === 'ref2v' ? { aspectRatio: [...HAPPYWAN_ASPECT_RATIOS] } : {}),
} satisfies EngineModeUiCaps])) as Record<HappyWanMode, EngineModeUiCaps>;

function engineEntry(id: HappyWanEngineId, label: string, rates: Record<(typeof HAPPYWAN_RESOLUTIONS)[number], number>): RawFalEngineEntry {
  const defaultFalModelId = happyWanFalEndpoint(id, 't2v');
  const engine: EngineCaps = {
    id, label, provider: 'Alibaba', status: 'live', latencyTier: 'standard', queueDepth: 0, region: 'global',
    modes: [...HAPPYWAN_MODES], maxDurationSec: HAPPYWAN_MAX_DURATION_SEC, resolutions: [...HAPPYWAN_RESOLUTIONS],
    aspectRatios: [...HAPPYWAN_ASPECT_RATIOS], fps: [], audio: true, upscale4k: false, extend: true,
    motionControls: false, keyframes: false, params: {},
    inputLimits: { promptMaxChars: HAPPYWAN_PROMPT_MAX_CHARS, promptMaxCharsSource: 'official', videoMaxMB: 100, videoMaxDurationSec: HAPPYWAN_MAX_DURATION_SEC },
    modeCaps, inputSchema,
    pricing: { unit: 'USD/s', base: rates['1080p'], byResolution: rates, currency: 'USD' },
    pricingDetails: { currency: 'USD', perSecondCents: { default: rates['1080p'] * 100,
      byResolution: { '480p': rates['480p'] * 100, '720p': rates['720p'] * 100, '1080p': rates['1080p'] * 100 } } },
    updatedAt: '2026-12-07T00:00:00Z', ttlSec: 600, availability: 'available', brandId: 'alibaba',
    providerMeta: { provider: 'alibaba', modelSlug: defaultFalModelId },
    brandAssetPolicy: { logoAllowed: false, textOnly: true },
  };
  return {
    id, marketingName: label, provider: 'Alibaba', brandId: 'alibaba', availability: 'available', logoPolicy: 'textOnly',
    engine, defaultFalModelId,
    modes: HAPPYWAN_MODES.map((mode) => ({ mode, falModelId: happyWanFalEndpoint(id, mode), ui: modeCaps[mode] })),
    seo: { title: `${label} AI Video Generator | MaxVideoAI`, description: `Create, edit and extend videos with ${label}.`, canonicalPath: `/models/${id}` },
    prompts: [],
  };
}

export const HAPPYWAN_FAL_ENGINE_REGISTRY: RawFalEngineEntry[] = [
  engineEntry('happywan', 'HappyWan', { '480p': 0.05, '720p': 0.10, '1080p': 0.20 }),
  engineEntry('happywan-prime', 'HappyWan Prime', { '480p': 0.068, '720p': 0.14, '1080p': 0.28 }),
];
