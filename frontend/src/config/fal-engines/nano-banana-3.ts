import { listNanoBanana3EditorialImages } from '../../../lib/nano-banana-3-editorial-images';
import type { EngineCaps } from '../../../types/engines';
import {
  NANO_BANANA_3_ASPECT_RATIOS,
  NANO_BANANA_3_BACKGROUNDS,
  NANO_BANANA_3_ENGINE_ID,
  NANO_BANANA_3_MAX_REFERENCE_BYTES,
  NANO_BANANA_3_MAX_REFERENCES,
  NANO_BANANA_3_MODEL_ID,
  NANO_BANANA_3_RESOLUTIONS,
  NANO_BANANA_3_THINKING_LEVELS,
} from '../../lib/image/nano-banana-3';
import type { RawFalEngineEntry } from './types';

const aspectRatios = [...NANO_BANANA_3_ASPECT_RATIOS];
const resolutions = [...NANO_BANANA_3_RESOLUTIONS];
const formats = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'];
const maxReferenceMB = NANO_BANANA_3_MAX_REFERENCE_BYTES / 1_000_000;
const hero = listNanoBanana3EditorialImages(NANO_BANANA_3_ENGINE_ID).find(asset => asset.role === 'hero')!;

const engine: EngineCaps = {
  id: NANO_BANANA_3_ENGINE_ID,
  label: 'Nano Banana 3',
  provider: 'Google',
  version: '3',
  status: 'live',
  latencyTier: 'standard',
  queueDepth: 0,
  region: 'global',
  modes: ['t2i', 'i2i'],
  maxDurationSec: 1,
  resolutions,
  aspectRatios,
  fps: [1],
  audio: false,
  upscale4k: true,
  extend: false,
  motionControls: false,
  keyframes: false,
  params: {},
  inputLimits: { imageMaxMB: maxReferenceMB },
  inputSchema: {
    required: [{ id: 'prompt', type: 'text', label: 'Prompt' }],
    optional: [
      { id: 'num_images', type: 'number', label: 'Number of images', min: 1, max: 1, default: 1 },
      {
        id: 'image_urls', type: 'image', label: 'Reference images', modes: ['i2i'], requiredInModes: ['i2i'],
        minCount: 1, maxCount: NANO_BANANA_3_MAX_REFERENCES, source: 'either',
        description: `Keep the images in the intended order. Each image may be up to ${maxReferenceMB} MB.`,
      },
      { id: 'resolution', type: 'enum', label: 'Resolution', values: resolutions, default: '1k' },
      { id: 'aspect_ratio', type: 'enum', label: 'Aspect ratio', values: aspectRatios, default: '1:1' },
      { id: 'thinking_level', type: 'enum', label: 'Thinking level', values: [...NANO_BANANA_3_THINKING_LEVELS], default: 'medium' },
      {
        id: 'background', type: 'enum', label: 'Background', values: [...NANO_BANANA_3_BACKGROUNDS], default: 'opaque',
        description: 'Opaque returns a JPEG. Transparent requests a PNG with native alpha.',
      },
    ],
    constraints: { supportedFormats: formats, maxImageSizeMB: maxReferenceMB, ownedAssetModes: ['i2i'] },
  },
  updatedAt: '2026-12-09T00:00:00Z',
  ttlSec: 600,
  providerMeta: { provider: 'google_vertex_image', modelSlug: NANO_BANANA_3_MODEL_ID },
  availability: 'available',
  brandId: 'google',
};

export const NANO_BANANA_3_FAL_ENGINE_REGISTRY: RawFalEngineEntry[] = [{
  id: NANO_BANANA_3_ENGINE_ID,
  marketingName: 'Nano Banana 3',
  cardTitle: 'Nano Banana 3',
  provider: 'Google',
  brandId: 'google',
  versionLabel: '3',
  availability: 'available',
  logoPolicy: 'textOnly',
  engine,
  modes: (['t2i', 'i2i'] as const).map(mode => ({
    mode,
    falModelId: NANO_BANANA_3_MODEL_ID,
    ui: {
      modes: [mode], resolution: resolutions, aspectRatio: aspectRatios,
      ...(mode === 'i2i' ? { acceptsImageFormats: formats, maxUploadMB: maxReferenceMB } : {}),
    },
  })),
  media: {
    imagePath: hero.display.url,
    videoUrl: hero.original.url,
    altText: 'Cobalt NACRE 03 perfume bottle on limestone',
  },
  defaultFalModelId: NANO_BANANA_3_MODEL_ID,
  type: 'image',
  billingNote: 'Fixed price for one raster image, based on the output size.',
  seo: {
    title: 'Nano Banana 3 | MaxVideoAI',
    description: 'Create and edit product images, localize campaign visuals, or isolate a product as a transparent PNG with Google Nano Banana 3.',
    canonicalPath: '/models/nano-banana-3',
  },
  seoText: 'Generate or edit a single 1K, 2K, or 4K raster image through Google Vertex AI.',
  prompts: [],
}];
