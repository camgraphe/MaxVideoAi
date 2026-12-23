import { storyboardPricingSize } from './storyboard-selection';
import type { StoryboardRetouchLayout } from '@/lib/storyboard-retouch';
import { isKlingImageV4EngineId } from '@/lib/image/kling-image-v4';
import { NANO21_ENGINE_ID, normalizeNano21Settings, assertNano21Scenario } from '@/lib/nano-banana-2-1';
import { NANO_BANANA_3_ENGINE_ID, assertNanoBanana3Scenario } from '@/lib/image/nano-banana-3';
import { isGptImage26EngineId } from '@/lib/image/gptImage26';
import { LIVE_MEMBERSHIP_POLICY } from '@/lib/membership-policy';
import { computeBillingProductSnapshot } from '@/lib/billing-products';
import { isLumaAgentsImageEngineId } from '@/lib/luma-agents';
import { isGptImage25EngineId } from '@/lib/image/gptImage2';
import { isSeedreamEngineId } from '@/lib/image/seedream';
import { computeCanonicalBillingSnapshot } from '@/server/pricing/quote-billing';
import type { TrustedQuotedBilling } from '@/server/generations/initial-job-reservation';
import type { BillingProductKey, JobSurface } from '@/types/billing';
import type { EngineCaps, PricingSnapshot } from '@/types/engines';
import type { GptImage2ImageSize } from '@/lib/image/gptImage2';
import type { ImageGenerationMode, ImageGenerationRequest } from '@/types/image-generation';
import { applyStoryboardImagePricing } from './storyboard-image-billing';
import { assertDisplayedCustomerTariffRevision, CustomerTariffRevisionError } from '@/server/pricing/customer-tariff-revision';
import { ImageGenerationExecutionError } from './image-generation-error';

const DISPLAY_CURRENCY = 'USD';

export async function resolveImageGenerationPricingSnapshot(params: {
  engine: EngineCaps;
  mode: ImageGenerationMode;
  durationSec: number;
  resolution: string;
  customImageSize: GptImage2ImageSize | null;
  editReferenceSize?: GptImage2ImageSize | null;
  storyboardRender?: StoryboardRetouchLayout;
  quality: string | null;
  complexity?: string;
  combinedImageCount: number;
  enableWebSearch: boolean;
  thinkingLevel?: string | null;
  maxOutputTokens?: number;
  systemInstruction?: string;
  enableImageSearch?: boolean;
  numImages: number;
  billingProductKey: BillingProductKey | null;
  billingQuantityMultiplier: number;
  jobSurface: JobSurface;
  source: ImageGenerationRequest['source'] | undefined;
  metadata: ImageGenerationRequest['metadata'] | null;
  includedKlingFirstFrameParentJobId: string | null;
  resolvedAspectRatio: string | null;
  trustedQuotedBilling: TrustedQuotedBilling | undefined;
  customerTariffRevision?: string | null;
}): Promise<{ pricing: PricingSnapshot; membershipTier: string | undefined }> {
  const membershipTier = params.trustedQuotedBilling?.membershipTier ?? LIVE_MEMBERSHIP_POLICY.tier;
  const isNanoBanana3 = params.engine.id === NANO_BANANA_3_ENGINE_ID;
  const referenceImageCount = isLumaAgentsImageEngineId(params.engine.id)
    ? params.mode === 'i2i'
      ? Math.max(0, params.combinedImageCount - 1)
      : params.combinedImageCount
    : isNanoBanana3 || params.engine.id === NANO21_ENGINE_ID || (isGptImage25EngineId(params.engine.id) || isGptImage26EngineId(params.engine.id)) && params.mode === 'i2i'
      ? params.combinedImageCount
      : undefined;
  const nano21 = params.engine.id === NANO21_ENGINE_ID ? normalizeNano21Settings(params) : null;
  if (isKlingImageV4EngineId(params.engine.id) && params.billingProductKey) {
    throw new Error('Kling Image 4.0 requires its own exact customer tariff.');
  }
  if (nano21 && params.billingProductKey) throw new Error('Nano Banana 2.1 requires its own exact customer tariff.');
  if (isNanoBanana3) {
    if (params.billingProductKey) throw new Error('Nano Banana 3 requires its own exact customer tariff.');
    assertNanoBanana3Scenario({
      mode: params.mode, referenceImageCount, outputCount: params.numImages, aspectRatio: params.resolvedAspectRatio,
    });
  }
  if (isGptImage26EngineId(params.engine.id) && params.billingProductKey) throw new Error('GPT Image 2.6 requires its own exact customer tariff.');
  if (nano21) assertNano21Scenario({ ...nano21, mode: params.mode, referenceImageCount: params.combinedImageCount, outputCount: params.numImages, aspectRatio: params.resolvedAspectRatio });
  const size = storyboardPricingSize(params.resolution, params.customImageSize, params.editReferenceSize ?? null,
    params.storyboardRender, params.quality);
  let pricing = params.trustedQuotedBilling
    ? JSON.parse(JSON.stringify(params.trustedQuotedBilling.pricing)) as PricingSnapshot
    : params.billingProductKey
      ? await computeBillingProductSnapshot({
        productKey: params.billingProductKey,
        quantity: params.numImages * Math.max(1, Math.round(params.billingQuantityMultiplier)),
        membershipTier,
        engineId: params.engine.id,
        })
      : await computeCanonicalBillingSnapshot({
        engine: params.engine,
        ...(nano21 ?? {}),
        durationSec: params.durationSec,
        resolution: size.resolution,
        mode: params.mode,
        aspectRatio: params.resolvedAspectRatio,
        customImageSize: size.customImageSize,
        quality: params.quality,
        complexity: params.complexity,
        referenceImageCount,
        ...(isSeedreamEngineId(params.engine.id) || isKlingImageV4EngineId(params.engine.id) ? { inputImageCount: params.mode === 'i2i' ? params.combinedImageCount : 0 } : {}),
        membershipTier,
        currency: DISPLAY_CURRENCY,
        addons: params.enableWebSearch ? { enable_web_search: true } : undefined,
        });

  if (params.trustedQuotedBilling) {
    if (
      !Number.isSafeInteger(pricing.totalCents)
      || pricing.totalCents < 0
      || pricing.currency !== DISPLAY_CURRENCY
      || pricing.membershipTier !== params.trustedQuotedBilling.membershipTier
    ) {
      throw new Error('Invalid trusted quoted image billing.');
    }
    return { pricing, membershipTier };
  }

  try {
    pricing = await applyStoryboardImagePricing({
      pricing,
      engine: params.engine,
      jobSurface: params.jobSurface,
      source: params.source,
      metadata: params.metadata,
      includedKlingFirstFrameParentJobId: params.includedKlingFirstFrameParentJobId,
      ...size,
      complexity: params.complexity,
      referenceImageCount,
      quality: params.quality,
      resolvedAspectRatio: params.resolvedAspectRatio,
      membershipTier,
      currency: DISPLAY_CURRENCY,
    });
    // The included frame is already paid by its validated parent storyboard bundle.
    if (!params.includedKlingFirstFrameParentJobId) assertDisplayedCustomerTariffRevision(params.customerTariffRevision, pricing);
  } catch (error) {
    if (!(error instanceof CustomerTariffRevisionError)) throw error;
    throw new ImageGenerationExecutionError(error.message, { mode: params.mode, status: error.status, code: error.code });
  }
  return { pricing, membershipTier };
}
