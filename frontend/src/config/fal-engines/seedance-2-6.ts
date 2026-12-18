import { SEEDANCE_26_MODES as launchModes, seedance26RequiresOwnedMedia, seedanceModelArkReferenceLimits } from '../../../lib/seedance-model-variants';
import {
  BYTEPLUS_SEEDANCE_2_6_DEFAULT_MODEL_ID, BYTEPLUS_SEEDANCE_2_6_FLASH_DEFAULT_MODEL_ID,
} from '../../server/video-providers/byteplus-modelark-constants';
import { seedance25OutputDimensions } from '../../../lib/seedance-output-dimensions';
import type { EngineCaps, Resolution } from '../../../types/engines';
import type { RawFalEngineEntry } from './types';

const durations = Array.from({ length: 27 }, (_, i) => i + 4);
const ratios = ['16:9', '9:16'] as const;
const formats = ['jpg', 'jpeg', 'png', 'webp'];
const workflows = {
  t2v: ['text-to-video', 'Direct a 4–30 second shot with optional sound.'],
  i2v: ['image-to-video', 'Animate a start frame and optionally supply the last frame.'],
  ref2v: ['reference-to-video', 'Combine image, motion and sound references to direct a new shot.'],
  v2v: ['video-to-video', 'Edit one 4–30 second clip. The source determines timing and framing.'],
  extend: ['extend', 'Continue a source clip. Choose the length of the new segment.'],
} as const;

// Constrain the launch to the two verified raster shapes. Never inherit 2.5
// automatic timing, MOV output, 480p or Draft/final controls.
function buildEngine(flash: boolean): RawFalEngineEntry {
  const id = flash ? 'seedance-2-6-flash' : 'seedance-2-6';
  const version = flash ? '2.6 Flash' : '2.6';
  const label = 'Seedance ' + version;
  const modelSlug = flash ? BYTEPLUS_SEEDANCE_2_6_FLASH_DEFAULT_MODEL_ID : BYTEPLUS_SEEDANCE_2_6_DEFAULT_MODEL_ID;
  const resolutions: Resolution[] = flash ? ['720p', '1080p'] : ['720p', '1080p', '4k'];
  const endpoint = flash ? 'byteplus/dreamina-seedance-2.6-flash/' : 'byteplus/dreamina-seedance-2.6/';
  const limits = seedanceModelArkReferenceLimits(id);
  // Public LIST for supplier estimates. Only canonical tariff cells set customer prices.
  const list = flash
    ? { '720p': { no_video_input: 0.0047, video_input: 0.0028 }, '1080p': { no_video_input: 0.0042, video_input: 0.0025 } }
    : { '720p': { no_video_input: 0.0117, video_input: 0.007 }, '1080p': { no_video_input: 0.0128, video_input: 0.0077 },
        '4k': { no_video_input: 0.0052, video_input: 0.0032 } };
  const engine: EngineCaps = {
    id, label, version, provider: 'ByteDance', brandId: 'bytedance',
    status: 'live', availability: 'available', region: 'ap-southeast-1', queueDepth: 0, latencyTier: 'standard',
    modes: [...launchModes], maxDurationSec: 30, aspectRatios: [...ratios], resolutions,
    fps: [24], audio: true, upscale4k: false, extend: true, motionControls: false, keyframes: false, params: {},
    inputLimits: { imageMaxMB: 30, videoMaxMB: 200, videoMaxDurationSec: 30, audioMaxMB: 15 },
    inputSchema: {
      required: [
        { id: 'prompt', type: 'text', label: 'Prompt' },
        { id: 'image_url', type: 'image', label: 'Start image', modes: ['i2v'], requiredInModes: ['i2v'],
          minCount: 1, maxCount: 1, source: 'either', acceptedFileExtensions: [...formats] },
      ],
      optional: [
        { id: 'end_image_url', type: 'image', label: 'End image', modes: ['i2v'], minCount: 1,
          maxCount: 1, source: 'either', acceptedFileExtensions: [...formats] },
        { id: 'image_urls', type: 'image', label: 'Reference images', modes: ['ref2v', 'v2v'],
          minCount: 0, maxCount: limits.image, source: 'either', acceptedFileExtensions: [...formats] },
        { id: 'video_urls', type: 'video', label: 'Reference clips', modes: ['ref2v'],
          minCount: 0, maxCount: limits.video, minDurationSec: 2, maxDurationSec: 30,
          source: 'either', acceptedFileExtensions: ['mp4', 'mov'] },
        { id: 'audio_urls', type: 'audio', label: 'Audio references', modes: ['ref2v', 'v2v'],
          minCount: 0, maxCount: limits.audio, minDurationSec: 2, maxDurationSec: 30,
          source: 'either', acceptedFileExtensions: ['mp3', 'wav'], acceptedMimeTypes: ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav'] },
        { id: 'video_url', type: 'video', label: 'Source video', modes: ['v2v'], requiredInModes: ['v2v'],
          minCount: 1, maxCount: 1, minDurationSec: 4, maxDurationSec: 30, source: 'either', acceptedFileExtensions: ['mp4', 'mov'] },
        { id: 'extension_source_videos', type: 'video', label: 'Clip to extend', modes: ['extend'], requiredInModes: ['extend'],
          minCount: 1, maxCount: 1, minDurationSec: 2, maxDurationSec: 30, source: 'either', acceptedFileExtensions: ['mp4', 'mov'] },
        { id: 'duration', type: 'enum', modes: ['t2v', 'i2v', 'ref2v', 'extend'], label: 'Duration (seconds)', values: durations.map(String), default: '4', min: 4, max: 30 },
        { id: 'aspect_ratio', type: 'enum', label: 'Aspect ratio', modes: flash ? ['t2v', 'i2v', 'ref2v'] : ['t2v', 'ref2v'], values: [...ratios], default: '16:9' },
        { id: 'resolution', type: 'enum', label: 'Resolution', values: resolutions, default: '720p' },
        { id: 'generate_audio', type: 'boolean', label: 'Audio', default: true },
      ],
      referenceBudget: {
        fieldIds: ['image_url', 'end_image_url', 'image_urls', 'video_url', 'video_urls', 'extension_source_videos', 'audio_urls'],
        maxTotal: limits.image + limits.video + limits.audio, maxByType: limits,
        countUniqueUrls: true, modes: ['i2v', 'ref2v', 'v2v', 'extend'],
      },
      constraints: {
        ownedAssetModes: launchModes.filter(mode => seedance26RequiresOwnedMedia(id, mode)),
        supportedFormats: [...formats, 'mp4', 'mov', 'mp3', 'wav'],
        maxImageSizeMB: 30, minImageSidePx: 300, maxVideoSizeMB: 200, maxAudioSizeMB: 15,
        atLeastOneReferenceField: ['image_urls', 'video_urls', 'audio_urls'], referenceAudioRequiresVisual: false,
        maxCombinedVideoDurationSec: 30, maxCombinedAudioDurationSec: 30, combinedDurationModes: ['ref2v', 'v2v', 'extend'],
      },
    },
    pricingDetails: { currency: 'USD', tokenPricing: {
      model: 'byteplus_tokens', unitPriceUsdPer1kTokens: list['720p'].no_video_input,
      unitPriceUsdPer1kTokensByResolution: Object.fromEntries(Object.entries(list).map(([size, price]) => [size, price.no_video_input])),
      unitPriceUsdPer1kTokensByResolutionAndInputType: list,
      framesPerSecond: 24, defaultAspectRatio: '16:9', rounding: 'ceil_cent',
      dimensions: Object.fromEntries(resolutions.map(res => [res, Object.fromEntries(
        ratios.map(ratio => [ratio, seedance25OutputDimensions(res, ratio)!]))])),
    } },
    pricing: { unit: 'USD/s', currency: 'USD', notes: 'Check the exact quote before generating.' },
    providerMeta: { provider: 'byteplus_modelark', modelSlug }, updatedAt: '2026-12-18T00:00:00Z', ttlSec: 600,
  };
  return {
    id, engine, provider: engine.provider, brandId: 'bytedance', versionLabel: version, marketingName: label,
    cardTitle: label, availability: 'available', logoPolicy: 'textOnly', type: 'textImage',
    defaultFalModelId: endpoint + 'text-to-video',
    modes: launchModes.map(mode => ({
      mode, falModelId: endpoint + workflows[mode][0],
      ui: {
        modes: [mode], duration: { options: [...durations], default: 4 }, resolution: [...resolutions],
        aspectRatio: mode === 'v2v' || mode === 'extend' || (!flash && mode === 'i2v') ? undefined : [...ratios], audioToggle: true,
        ...(mode === 'v2v' ? { durationPolicy: 'source_video' as const } : {}),
        ...(mode === 't2v' ? {} : { acceptsImageFormats: mode === 'extend' ? undefined : [...formats], maxUploadMB: mode === 'i2v' ? 30 : 200 }),
        notes: workflows[mode][1],
      },
    })),
    seo: { title: label + ' — MaxVideoAI', description: 'Create, animate, reference, edit or extend a shot with ' + label + '.', canonicalPath: '/models/' + id },
    prompts: [], promptExample: 'One slow dolly in. The conductor drops her baton and a wave breaks behind her.',
  };
}

export const SEEDANCE_2_6_FAL_ENGINE_REGISTRY = [buildEngine(false), buildEngine(true)];
