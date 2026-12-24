import { storyboardRetouchLayout, type StoryboardSelection } from '@/lib/storyboard-retouch';
import { STORYBOARD_EDIT_SOURCE, STORYBOARD_IMAGE_ENGINE_ID } from '@/lib/storyboard-pricing';
import { storyboardPricingSize } from './storyboard-selection';
import {
  assertKlingImageV4OutputCount, assertKlingImageV4ReferenceCount, isKlingImageV4EngineId,
} from '@/lib/image/kling-image-v4';
import { NANO21_ENGINE_ID, normalizeNano21Settings, assertNano21Scenario, assertNano21UnsupportedFields } from '@/lib/nano-banana-2-1';
import {
  NANO_BANANA_3_ENGINE_ID, assertNanoBanana3Scenario, assertNanoBanana3UnsupportedFields, normalizeNanoBanana3Settings,
} from '@/lib/image/nano-banana-3';
import { isGptImage26EngineId, normalizeGptImage26Settings } from '@/lib/image/gptImage26';
import { listFalEngines } from '@/config/falEngines';
import type { PricingSnapshot } from '@/types/engines';
import type { ImageGenerationMode, ImageGenerationRequest } from '@/types/image-generation';
import { isLumaAgentsImageEngineId } from '@/lib/luma-agents';
import { isSeedreamEngineId } from '@/lib/image/seedream';
import { applyStoryboardImagePricing } from './storyboard-image-billing';
import {
  clampRequestedImageCount,
  getImageInputField,
  resolveRequestedResolution,
  resolveRequestedAspectRatio,
} from '@/lib/image/inputSchema';
import {
  parseGptImage2SizeKey,
  isGptImageFamilyEngineId,
  isGptImage25EngineId,
  resolveGptImage2AutoInputImageSize,
  validateGptImage2CustomImageSize,
  type GptImage2ImageSize,
} from '@/lib/image/gptImage2';
import {
  computeCanonicalPublicSnapshot,
  computeCanonicalPublicStoryboardSnapshot,
} from '@/server/pricing/quote-public';
import type { PublicPricingMembershipTier } from '@/lib/pricing-public-quote';

export type ImageEstimateInput = Pick<
  ImageGenerationRequest,
  'engineId' | 'mode' | 'numImages' | 'resolution' | 'quality' | 'complexity' | 'aspectRatio' | 'background' | 'outputFormat' | 'thinkingLevel' | 'maxOutputTokens' | 'systemInstruction' | 'enableImageSearch'
> & {
  referenceImageCount?: number;
  referenceImageSizes?: Array<{ width: number; height: number }>;
  customImageSize?: GptImage2ImageSize | null;
  membershipTier?: PublicPricingMembershipTier;
  enableWebSearch?: boolean;
};

export type ImageEstimateNormalized = {
  engineId: string;
  mode: ImageGenerationMode;
  numImages: number;
  resolution: string;
  quality: string | null;
  complexity?: string;
  aspectRatio: string | null;
  customImageSize: GptImage2ImageSize | null;
  referenceImageCount: number;
  referenceImageSizes: GptImage2ImageSize[];
};

export type ImageEstimateErrorCode =
  | 'engine_unavailable'
  | 'mode_unsupported'
  | 'resolution_invalid'
  | 'image_size_invalid'
  | 'invalid_parameter';

export class ImageEstimateError extends Error {
  constructor(
    readonly code: ImageEstimateErrorCode,
    readonly status: 400 | 404,
    readonly options: {
      allowed?: string[];
      detail?: Record<string, unknown>;
    } = {}
  ) {
    super(code);
    this.name = 'ImageEstimateError';
  }

  get allowed(): string[] | undefined {
    return this.options.allowed;
  }

  get detail(): Record<string, unknown> | undefined {
    return this.options.detail;
  }
}

type WebImageEstimateInput = ImageEstimateInput & {
  enableWebSearch?: boolean;
  metadata?: ImageGenerationRequest['metadata'];
  source?: ImageGenerationRequest['source'];
  storyboardSelection?: StoryboardSelection;
};

type InternalImageEstimateInput = Omit<WebImageEstimateInput, 'referenceImageSizes'> & {
  referenceImageSizes?: Array<Partial<GptImage2ImageSize> | null>;
};

function normalizeReferenceImageSizes(
  sizes: InternalImageEstimateInput['referenceImageSizes']
): GptImage2ImageSize[] {
  if (!Array.isArray(sizes)) return [];
  return sizes.flatMap((size) => {
    if (!size || typeof size !== 'object') return [];
    const width = typeof size.width === 'number' ? size.width : NaN;
    const height = typeof size.height === 'number' ? size.height : NaN;
    return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0
      ? [{ width, height }]
      : [];
  });
}

async function estimateImageGenerationInternal(
  input: InternalImageEstimateInput,
  webExtensions: boolean
): Promise<{ pricing: PricingSnapshot; normalized: ImageEstimateNormalized }> {
  const engineId = typeof input.engineId === 'string' ? input.engineId : null;
  const mode: ImageGenerationMode = input.mode === 'i2i' || input.mode === 't2i' ? input.mode : 't2i';
  const requestedImages =
    typeof input.numImages === 'number' && Number.isFinite(input.numImages)
      ? Math.round(input.numImages)
      : 1;
  const engineEntry = listFalEngines().find((entry) => entry.id === engineId);
  if (!engineEntry || (engineEntry.category ?? 'video') !== 'image') {
    throw new ImageEstimateError('engine_unavailable', 404);
  }

  if (engineEntry.id === NANO21_ENGINE_ID && !engineEntry.surfaces.app.enabled) throw new ImageEstimateError('engine_unavailable',404);
  const engine = engineEntry.engine;
  const isKlingImage = isKlingImageV4EngineId(engine.id);
  const isGpt26 = isGptImage26EngineId(engine.id);
  const isNanoBanana3 = engine.id === NANO_BANANA_3_ENGINE_ID;
  if ((isKlingImage || isGpt26 || isNanoBanana3) && !engineEntry.surfaces.app.enabled) throw new ImageEstimateError('engine_unavailable', 404);
  const numImages = clampRequestedImageCount(engine, mode, requestedImages);
  if (!engineEntry.modes.some((entry) => entry.mode === mode)) {
    throw new ImageEstimateError('mode_unsupported', 400);
  }

  const resolutionResult = resolveRequestedResolution(
    engine,
    mode,
    typeof input.resolution === 'string' ? input.resolution : null
  );
  if (!resolutionResult.ok) {
    throw new ImageEstimateError('resolution_invalid', 400, { allowed: resolutionResult.allowed });
  }

  const gpt26 = isGpt26 ? normalizeGptImage26Settings({ ...input, referenceImageSizes: undefined }) : null;
  if (gpt26 && input.referenceImageCount !== undefined && !Number.isInteger(input.referenceImageCount)) throw new ImageEstimateError('image_size_invalid', 400);

  const rawReferenceSizes = Array.isArray(input.referenceImageSizes) ? input.referenceImageSizes : [];
  const referenceImageSizes = normalizeReferenceImageSizes(rawReferenceSizes);
  let customImageSize = gpt26?.customImageSize ?? parseGptImage2SizeKey(resolutionResult.resolution);
  if (isGptImageFamilyEngineId(engine.id) && resolutionResult.resolution === 'custom') {
    const result = validateGptImage2CustomImageSize(webExtensions ? input.customImageSize : undefined);
    if (!result.ok) {
      throw new ImageEstimateError('image_size_invalid', 400, {
        detail: { message: result.message, detail: result.detail },
      });
    }
    customImageSize = result.size;
  }
  if (isGptImageFamilyEngineId(engine.id) && mode === 'i2i' && resolutionResult.resolution === 'auto') {
    customImageSize = resolveGptImage2AutoInputImageSize(rawReferenceSizes);
  }

  const submittedReferenceSizeCount = rawReferenceSizes.filter(
    (entry) => entry && typeof entry === 'object'
  ).length;
  const explicitReferenceCount =
    typeof input.referenceImageCount === 'number' && Number.isFinite(input.referenceImageCount)
      ? Math.max(0, Math.round(input.referenceImageCount))
      : 0;
  const referenceImageCount = explicitReferenceCount || submittedReferenceSizeCount;
  if (isKlingImage) {
    try {
      assertKlingImageV4OutputCount(input.numImages === undefined ? 1 : input.numImages);
      assertKlingImageV4ReferenceCount(mode, input.referenceImageCount ?? referenceImageCount);
      if (!resolveRequestedAspectRatio(engine, mode, input.aspectRatio).ok) throw new Error('Unsupported Kling Image aspect ratio.');
    } catch (error) {
      throw new ImageEstimateError('invalid_parameter', 400, { detail: { message: (error as Error).message } });
    }
  }
  const pricedReferenceImageCount = isLumaAgentsImageEngineId(engine.id)
    ? mode === 'i2i'
      ? Math.max(0, referenceImageCount - 1)
      : referenceImageCount
    : (isGptImage25EngineId(engine.id) || isGptImage26EngineId(engine.id)) && mode === 'i2i'
      ? referenceImageCount
      : undefined;

  if (engine.id === NANO21_ENGINE_ID) assertNano21UnsupportedFields(input as unknown as Record<string, unknown>);
  const nano21 = engine.id === NANO21_ENGINE_ID ? normalizeNano21Settings(input) : null;
  if (nano21) assertNano21Scenario({ ...nano21, mode, referenceImageCount, outputCount: input.numImages, aspectRatio: input.aspectRatio });
  if (isNanoBanana3) {
    try {
      assertNanoBanana3UnsupportedFields(input);
      normalizeNanoBanana3Settings(input);
      assertNanoBanana3Scenario({ ...input, mode, referenceImageCount: input.referenceImageCount ?? referenceImageCount, outputCount: input.numImages });
    } catch (error) {
      throw new ImageEstimateError('invalid_parameter', 400, { detail: { message: (error as Error).message } });
    }
  }
  const selection = input.storyboardSelection;
  const render = storyboardRetouchLayout(customImageSize, selection);
  if (selection !== undefined && (!webExtensions || !render || input.source !== STORYBOARD_EDIT_SOURCE ||
      engine.id !== STORYBOARD_IMAGE_ENGINE_ID || mode !== 'i2i' || numImages !== 1 || referenceImageCount !== 1 ||
      referenceImageSizes[0]?.width !== customImageSize?.width || referenceImageSizes[0]?.height !== customImageSize?.height)) {
    throw new ImageEstimateError('invalid_parameter', 400);
  }
  const size = storyboardPricingSize(resolutionResult.resolution, customImageSize,
    resolveGptImage2AutoInputImageSize(referenceImageSizes), selection ? { count: selection.frameCount, render } : undefined,
    gpt26?.quality ?? input.quality ?? null);
  const pricing = await computeCanonicalPublicSnapshot({
    ...(nano21 ? { ...nano21, referenceImageCount } : {}),
    engine,
    durationSec: numImages,
    aspectRatio: typeof input.aspectRatio === 'string' ? input.aspectRatio : undefined,
    resolution: size.resolution,
    mode,
    customImageSize: size.customImageSize,
    quality: typeof input.quality === 'string' ? input.quality : undefined,
    ...(gpt26 ? { complexity: gpt26.complexity } : {}),
    referenceImageCount: nano21 || isNanoBanana3 ? referenceImageCount : pricedReferenceImageCount,
    ...(isSeedreamEngineId(engine.id) || isKlingImage ? { inputImageCount: mode === 'i2i' ? referenceImageCount : 0 } : {}),
    membershipTier: input.membershipTier,
    currency: engine.pricing?.currency ?? 'USD',
    addons:
      webExtensions &&
      getImageInputField(engine, 'enable_web_search', mode) &&
      input.enableWebSearch === true
        ? { enable_web_search: true }
        : undefined,
  });

  const finalPricing = webExtensions ? await applyStoryboardImagePricing({
    pricing, engine, jobSurface: 'storyboard', source: input.source, metadata: input.metadata,
    includedKlingFirstFrameParentJobId: null,
    ...size, quality: gpt26?.quality ?? input.quality ?? null,
    complexity: gpt26?.complexity, referenceImageCount,
    resolvedAspectRatio: input.aspectRatio ?? null, membershipTier: input.membershipTier,
    currency: engine.pricing?.currency ?? 'USD',
  }, {
    quoteImage: computeCanonicalPublicSnapshot,
    quoteStoryboard: computeCanonicalPublicStoryboardSnapshot,
  }) : pricing;

  return {
    pricing: finalPricing,
    normalized: {
      engineId: engineEntry.id,
      mode,
      numImages,
      resolution: resolutionResult.resolution,
      quality: typeof input.quality === 'string' ? input.quality : null,
      ...(gpt26 ? { complexity: gpt26.complexity } : {}),
      aspectRatio: typeof input.aspectRatio === 'string' ? input.aspectRatio : null,
      customImageSize,
      referenceImageCount,
      referenceImageSizes,
    },
  };
}

export async function estimateImageGeneration(
  input: ImageEstimateInput
): Promise<{ pricing: PricingSnapshot; normalized: ImageEstimateNormalized }> {
  return estimateImageGenerationInternal(
    {
      engineId: input.engineId,
      mode: input.mode,
      numImages: input.numImages,
      resolution: input.resolution,
      customImageSize: input.customImageSize,
      quality: input.quality,
      complexity: input.complexity,
      aspectRatio: input.aspectRatio,
      referenceImageCount: input.referenceImageCount,
      referenceImageSizes: input.referenceImageSizes,
      membershipTier: input.membershipTier,
      enableWebSearch: input.enableWebSearch,
      thinkingLevel: input.thinkingLevel, maxOutputTokens: input.maxOutputTokens, systemInstruction: input.systemInstruction, enableImageSearch: input.enableImageSearch,
    },
    true
  );
}

export async function estimateWebImageGeneration(
  input: WebImageEstimateInput
): Promise<{ pricing: PricingSnapshot; normalized: ImageEstimateNormalized }> {
  return estimateImageGenerationInternal(input, true);
}
