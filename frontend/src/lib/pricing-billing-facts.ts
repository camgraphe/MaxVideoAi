import { isKlingImageV4EngineId, KLING_IMAGE_V4_ENDPOINTS } from '@/lib/image/kling-image-v4';
import { KLING_IMAGE_V4_LIST_CHECKED_AT, klingImageV4PricingUsage, klingImageV4SupplierCost } from '@/lib/image/kling-image-v4-pricing';
import { isNewSeedreamEngineId, seedreamNewModelPricingUsage } from '@/lib/image/seedream-pricing';
import { klingV4FlashPricingUsage, KLING_V4_FLASH_PRICING_SOURCE } from './kling-v4-flash-pricing';
import { klingV45PricingUsage } from './kling-v4-5-preview-pricing';
import { isGptImage26EngineId } from '@/lib/image/gptImage26';
import { calculateGptImage26ListOutputComponents } from '@/lib/image/gptImage26Pricing';
import { klingV4PricingUsage, KLING_V4_PRICING_SOURCE, KLING_V4_4K_PRICING_CHECKED_AT } from './kling-v4-pricing';
import { NANO21_ENGINE_ID } from '@/lib/nano-banana-2-1';
import { calculateNano21ListImageComponents } from '@/lib/nano-banana-2-1-pricing';
import { NANO_BANANA_3_ENGINE_ID } from '@/lib/image/nano-banana-3';
import { calculateNanoBanana3ListImageComponents } from '@/lib/image/nano-banana-3-pricing';
import { isFluxLtxSourceOperation, fluxLtxReferenceRate, fluxLtxDurationBounds } from '../../lib/flux-ltx-operations';
import { isH3SourceOperation, h3OperationRate } from '../../lib/h3-source-operations';
import { klingOperationPublishedRate } from '@/lib/kling-operation-pricing';
import { normalizeVideoOperation, usesOperationReferenceSettlement } from '@/lib/video-operation';
import {
  computePricingDefinitionFacts,
  type PricingFacts,
  type PricingSnapshot,
} from '@maxvideoai/pricing';
import {
  isGptImage25EngineId,
  calculateGptImage25ProviderPrice,
  normalizeGptImage2Quality,
  normalizeGptImageQuality,
  resolveGptImage2PricingTier,
} from '@/lib/image/gptImage2';
import { isLumaAgentsImageEngineId, isLumaRay32EngineId, isLumaRay32PublicMode } from '@/lib/luma-agents';
import {
  calculateLumaAgentsImageReferencePrice,
  calculateLumaRay32DirectPrice,
  calculateLumaRay32ReferencePrice,
} from '@/lib/luma-agents-pricing';
import {
  getLumaRay2DurationInfo,
  getLumaRay2ResolutionInfo,
  isLumaRay2EditMode,
  isLumaRay2EngineId,
  isLumaRay2GenerateMode,
  normaliseLumaRay2Loop,
  LUMA_RAY2_ERROR_UNSUPPORTED,
} from '@/lib/luma-ray2';
import { calculateLumaRay2EditPrice, calculateLumaRay2Price, type LumaRay2EditWorkflow } from '@/lib/luma-ray2-pricing';
import { getLumaRay2BasePriceUsd, getLumaRay2EditRateUsd } from '@/lib/luma-ray2-pricing-config';
import type { PricingContext } from '@/lib/pricing-context';
import { projectManualTariffMedia, projectManualTariffAudio } from '@/lib/pricing-manual-media';
import { applyEngineVariantPricing } from '@/lib/pricing-addons';
import { normalizeSeedancePricingContext } from '@/lib/seedance-option-pricing';
import { applyEnginePricingOverride, buildPricingDefinition } from '@/lib/pricing-definition';
import { isWan3EngineId, withWan3InputVideoPricing } from '@/lib/wan3-pricing';
import { isHappyWanEngineId } from '@/lib/happywan';
import { computeHappyWanPricingFacts } from '@/lib/happywan-pricing';
import { getPricingKernel } from '@/lib/pricing-kernel';
import {
  computeSeedance2TokenQuote,
  isSeedance2TokenPricing,
  roundUsdUpToCents,
  resolveSeedance2TariffAspectRatio,
} from '@/lib/seedance-2-pricing';
import type { EnginePricingDetails } from '@/types/engines';
import { isMinimaxH3EngineId } from '@/lib/minimax-h3';
import { h3QuoteReferences, h3MaxQuoteReferences } from '@/lib/minimax-h3-commercial-reference';
import { isMinimaxH3MaxEngineId } from '@/lib/minimax-h3-max';
import {
  MINIMAX_H3_MAX_PRICING_SOURCE,
} from '@/lib/minimax-h3-max-pricing';
import {
  calculateGoogleOmniProviderCost,
  GOOGLE_OMNI_PRICING_SOURCE,
  resolveGoogleOmniPricingInput,
} from '@/lib/google-omni-pricing';

export type BillingPricingFacts = {
  facts: PricingFacts;
  base: PricingSnapshot['base'];
  addons: PricingSnapshot['addons'];
  meta: Record<string, unknown>;
  compatibilityProfileId: string;
};

function booleanAddon(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
  return false;
}

function resultFromFacts(params: {
  engineId: string;
  currency: string;
  vendorSubtotalExactCents: number;
  legacyRetailBasisExactCents?: number;
  base: PricingSnapshot['base'];
  addons?: PricingSnapshot['addons'];
  meta?: Record<string, unknown>;
  factsMetadata?: Record<string, unknown>;
  compatibilityProfileId?: string;
}): BillingPricingFacts {
  return {
    facts: {
      engineId: params.engineId,
      currency: params.currency,
      vendorSubtotalExactCents: params.vendorSubtotalExactCents,
      ...(params.legacyRetailBasisExactCents !== undefined && params.legacyRetailBasisExactCents !== params.vendorSubtotalExactCents
        ? { legacyRetailBasisExactCents: params.legacyRetailBasisExactCents } : {}),
      unit: params.base.unit ?? 'sec',
      quantity: params.base.seconds,
      ...(params.factsMetadata ? { metadata: params.factsMetadata } : {}),
    },
    base: { ...params.base },
    addons: (params.addons ?? []).map((addon) => ({ ...addon })),
    meta: { ...(params.meta ?? {}) },
    compatibilityProfileId: params.compatibilityProfileId ?? 'standard',
  };
}

function buildBillingPricingFactsInternal(
  context: PricingContext,
  pricingDetails: EnginePricingDetails | undefined,
  currency: string
): BillingPricingFacts {
  const { engine, durationSec, resolution } = context;
  if (isKlingImageV4EngineId(engine.id)) {
    if (currency !== 'USD') throw new Error('Kling Image supplier pricing is stated in USD.');
    const usage = klingImageV4PricingUsage(context);
    const { mode, inputImages, outputImages } = usage;
    const supplier = klingImageV4SupplierCost(usage);
    return resultFromFacts({
      engineId: engine.id, currency, vendorSubtotalExactCents: supplier.exactCents,
      base: { seconds: outputImages, rate: supplier.amountUsd / outputImages, unit: 'image', amountCents: supplier.exactCents },
      meta: {
        pricing_model: 'kling_image_v4_fal_usage',
        provider_cost_source: `https://fal.ai/models/${KLING_IMAGE_V4_ENDPOINTS[mode]}`,
        provider_cost_checked_at: KLING_IMAGE_V4_LIST_CHECKED_AT, provider_cost_published_output_usd: supplier.outputRateUsd,
        providerCostKind: 'published_list_estimate', providerCostListUsd: supplier.amountUsd,
        effective_supplier_charge_verified: false, input_image_count: inputImages, output_image_count: outputImages,
        image_result_type: outputImages === 1 ? 'single' : 'series',
      },
    });
  }
  if (isNewSeedreamEngineId(engine.id)) {
    const usage = seedreamNewModelPricingUsage(context, currency);
    return resultFromFacts({ engineId: engine.id, currency, vendorSubtotalExactCents: usage.totalUsd * 100,
      base: { seconds: 1, rate: usage.totalUsd, unit: 'image', amountCents: usage.totalUsd * 100 },
      factsMetadata: { manualTariffAspectRatio: null }, meta: usage.meta });
  }
  if (engine.id === 'kling-v4-5-preview') {
    const usage = klingV45PricingUsage(context, currency);
    return resultFromFacts({
      engineId: engine.id, currency, vendorSubtotalExactCents: usage.supplierExactCents,
      base: { seconds: durationSec, rate: usage.rateUsd, unit: 'sec', amountCents: Math.ceil(usage.supplierExactCents) },
      meta: usage.meta,
    });
  }
  if (engine.id === 'kling-v4-flash') {
    if (currency !== 'USD') throw new Error('Kling Flash supplier rates require USD.');
    const usage = klingV4FlashPricingUsage(context);
    return resultFromFacts({ engineId: engine.id, currency, vendorSubtotalExactCents: usage.supplierExactCents,
      base: { seconds: usage.outputDurationSec, rate: usage.supplierExactCents / 100 / usage.outputDurationSec, unit: 'sec', amountCents: Math.ceil(usage.supplierExactCents) },
      meta: { pricing_model: 'kling_v4_flash_fal_public_list', provider_cost_source: KLING_V4_FLASH_PRICING_SOURCE,
        provider_cost_checked_at: '2026-11-05', effective_supplier_charge_verified: false,
        input_video_duration_sec: usage.inputVideoDurationSec, output_duration_sec: usage.outputDurationSec,
        billable_seconds: usage.billableSeconds, has_video_input: usage.hasVideoInput } });
  }
  if (isGptImage26EngineId(engine.id)) {
    const { partialListUsd, meta } = calculateGptImage26ListOutputComponents(context, currency);
    return resultFromFacts({ engineId: engine.id, currency, vendorSubtotalExactCents: partialListUsd * 100,
      base: { seconds: durationSec, rate: partialListUsd / durationSec, unit: 'image', amountCents: partialListUsd * 100 }, meta });
  }
  if (engine.id === 'kling-v4') {
    if (currency !== 'USD') throw new Error('Kling V4 supplier rates are documented in USD only.');
    const usage = klingV4PricingUsage(context);
    return resultFromFacts({engineId:engine.id,currency,vendorSubtotalExactCents:usage.supplierExactCents,
      base:{seconds:usage.outputDurationSec,rate:usage.supplierExactCents/100/usage.outputDurationSec,unit:'sec',amountCents:Math.ceil(usage.supplierExactCents)},
      meta:{pricing_model:'kling_v4_fal_public_list',provider_cost_source:KLING_V4_PRICING_SOURCE,
        provider_cost_checked_at:resolution === '4k' ? KLING_V4_4K_PRICING_CHECKED_AT : '2026-10-25',effective_supplier_charge_verified:false,
        input_video_duration_sec:usage.inputVideoDurationSec,output_duration_sec:usage.outputDurationSec,
        billable_seconds:usage.billableSeconds,has_video_input:usage.hasVideoInput}});
  }
  if (engine.id === NANO21_ENGINE_ID) {
    const { partialListUsd, meta } = calculateNano21ListImageComponents(context, currency);
    return resultFromFacts({ engineId: engine.id, currency, vendorSubtotalExactCents: partialListUsd * 100,
      base: { seconds: 1, rate: partialListUsd, unit: 'image', amountCents: partialListUsd * 100 },
      meta });
  }
  if (engine.id === NANO_BANANA_3_ENGINE_ID) {
    const { partialListUsd, meta } = calculateNanoBanana3ListImageComponents(context, currency);
    return resultFromFacts({ engineId: engine.id, currency, vendorSubtotalExactCents: partialListUsd * 100,
      base: { seconds: 1, rate: partialListUsd, unit: 'image', amountCents: partialListUsd * 100 },
      meta });
  }
  if (['flux-3','flux-3-draft'].includes(engine.id) && context.mode==='ref2v') {
    const cents=engine.id==='flux-3-draft'?(resolution==='720p'?6:undefined):({'720p':17,'1080p':29} as Record<string,number>)[resolution??''];
    if(!cents||!Number.isSafeInteger(durationSec)||durationSec<5||durationSec>20||currency!=='USD')throw new Error('Unsupported keyframe pricing domain.');
    return resultFromFacts({engineId:engine.id,currency,vendorSubtotalExactCents:durationSec*cents,
      base:{seconds:durationSec,rate:cents/100,unit:'sec',amountCents:durationSec*cents},factsMetadata:{manualTariffAudio:null},
      meta:{pricing_model:'flux_keyframes',operation:'flux-keyframes',provider_cost_source:'dated_public_endpoint_rate_2026_10_24',effective_supplier_charge_verified:false}});
  }
  if (isFluxLtxSourceOperation(context.operation)) {
    const bounds=fluxLtxDurationBounds(context.operation);
    if (!Number.isFinite(durationSec)||durationSec<=0||(bounds.maxExclusive?durationSec>=bounds.max:durationSec>bounds.max)||currency!=='USD') throw new Error('Unsupported source operation pricing domain.');
    const cents=fluxLtxReferenceRate(context.operation,resolution??'');
    return resultFromFacts({engineId:engine.id,currency,vendorSubtotalExactCents:durationSec*cents,
      base:{seconds:durationSec,rate:cents/100,unit:'sec',amountCents:Math.ceil(durationSec*cents)},factsMetadata:{manualTariffAudio:null},
      meta:{pricing_model:'flux_ltx_source_operation',operation:context.operation,provider_cost_source:'dated_public_endpoint_rate_2026_10_24',effective_supplier_charge_verified:false,input_video_seconds:durationSec,pricing_basis:context.operation==='flux-draft-enhance'?'measured_owned_draft_duration':'measured_source_duration'}});
  }
  if (engine.id === 'luma-ray-3-2' && context.mode === 'extend') {
    const amount = ({ '540p': 15, '720p': 30, '1080p': 120 } as Record<string, number>)[resolution ?? ''];
    if (!amount || durationSec !== 5 || currency !== 'USD') throw new Error('Unsupported Luma fixed extension block.');
    return resultFromFacts({ engineId: engine.id, currency, vendorSubtotalExactCents: amount,
      base: { seconds: 5, rate: amount / 500, unit: 'sec', amountCents: amount },
      meta: { pricing_model: 'luma_fixed_extend', provider_cost_source: 'luma_single_keyframe_extend_public_price',
        fixed_extension_seconds: 5, output_layout: 'unverified' } });
  }
  if (engine.id === 'minimax-h3-max' && context.mode === 'v2v' && isH3SourceOperation(context.operation)) {
    const min = context.operation === 'h3-recast' ? 5 : 56/24, max = context.operation === 'h3-recast' ? 30 : 15;
    if (!Number.isFinite(durationSec) || durationSec < min || durationSec > max || currency !== 'USD') throw new Error('Unsupported H3 source pricing domain.');
    const cents = h3OperationRate(context.operation,resolution??'');
    return resultFromFacts({engineId:engine.id,currency,vendorSubtotalExactCents:durationSec*cents,
      base:{seconds:durationSec,rate:cents/100,unit:'sec',amountCents:Math.ceil(durationSec*cents)},
      meta:{pricing_model:'h3_source_operation',operation:context.operation,provider_cost_source:'dated_public_endpoint_rate_2026_10_24',effective_supplier_charge_verified:false,input_video_seconds:durationSec,reference_included:true} });
  }
  const operationRate = klingOperationPublishedRate(engine.id, context.mode ?? 't2v', context.operation);
  if (operationRate) {
    if (!Number.isFinite(durationSec) || durationSec < 3 || durationSec > 15) throw new Error('Unsupported Kling operation duration.');
    const expectedResolution = engine.id === 'kling-o3-standard' ? '720p' : engine.id === 'kling-o3-pro' ? '1080p' : '4k';
    if (resolution !== expectedResolution) throw new Error('Unsupported Kling operation resolution.');
    if (currency !== 'USD') throw new Error('Kling operation reference rates are documented in USD only.');
    const amount = durationSec * operationRate.centsPerSecond;
    return resultFromFacts({ engineId: engine.id, currency, vendorSubtotalExactCents: amount,
      base: { seconds: durationSec, rate: operationRate.centsPerSecond / 100, unit: 'sec', amountCents: Math.ceil(amount) },
      meta: { pricing_model: 'kling_fal_operation', videoOperation: operationRate,
        provider_cost_source: 'dated_public_endpoint_rate', effective_supplier_charge_verified: false,
        output_duration_sec: durationSec },
    });
  }

  const mode = context.mode ?? 't2v';

  if (engine.id === 'gemini-omni-flash') {
    const pricingInput = resolveGoogleOmniPricingInput({
      outputResolution: resolution,
      outputDurationSec: durationSec,
      inheritedDurationSec: context.inheritedDurationSec,
      mode,
      inputImageCount: context.inputImageCount,
      referenceImageCount: context.referenceImageCount,
      inputVideoDurationSec: context.inputVideoDurationSec,
    });
    const pricing = calculateGoogleOmniProviderCost(pricingInput);
    return resultFromFacts({
      engineId: engine.id,
      currency,
      vendorSubtotalExactCents: pricing.providerCostExactCents,
      base: {
        seconds: pricingInput.outputDurationSec,
        rate: pricing.providerCostUsd / pricingInput.outputDurationSec,
        unit: 'sec',
        amountCents: pricing.providerCostCents,
      },
      meta: {
        pricing_model: 'google_omni_tokens',
        provider_cost_source: GOOGLE_OMNI_PRICING_SOURCE,
        mode,
        output_resolution: pricingInput.outputResolution,
        output_duration_sec: pricingInput.outputDurationSec,
        input_image_count: pricingInput.inputImageCount,
        input_video_duration_sec: pricingInput.inputVideoDurationSec,
        cost_breakdown_usd: pricing,
      },
    });
  }

  if (isMinimaxH3MaxEngineId(engine.id)) {
    const { reference, legacyRetailBasisExactCents } = h3MaxQuoteReferences({
      mode: mode as 't2v' | 'i2v' | 'ref2v',
      durationSec,
      resolution: resolution as '480P' | '768P' | '1080P',
      referenceTokenBudget: context.referenceTokenBudget,
      verifiedReferenceTokenCount: context.verifiedReferenceTokenCount,
    });
    const referenceTokenCents = Math.round(reference.referenceTokenSubtotalUsd * 100);
    return resultFromFacts({
      engineId: engine.id,
      currency,
      vendorSubtotalExactCents: reference.providerCostExactCents,
      base: {
        seconds: durationSec,
        rate: reference.ratePerSecondUsd,
        unit: 'sec',
        amountCents: Math.round(reference.outputSubtotalUsd * 100),
      },
      addons: referenceTokenCents > 0
        ? [{ type: 'reference_tokens_above_4096', amountCents: referenceTokenCents }]
        : [],
      legacyRetailBasisExactCents,
      compatibilityProfileId: 'provider-reference-current',
      meta: {
        pricing_model: 'minimax_h3_max_output_plus_reference_tokens',
        provider_cost_source: MINIMAX_H3_MAX_PRICING_SOURCE,
        public_provider: 'MiniMax',
        public_family: 'Hailuo',
        mode,
        reference_pricing_basis: reference.referencePricingBasis,
        provider_cost_is_estimate: context.referenceTokenBudget !== undefined,
        cost_breakdown_usd: reference,
      },
    });
  }

  if (isMinimaxH3EngineId(engine.id)) {
    const { reference, legacyRetailBasisExactCents } = h3QuoteReferences({
      durationSec,
      resolution: resolution as '480P' | '768P' | '2K' | '4K',
      referenceImageCount: context.referenceImageCount,
    });
    const baseAmountCents = Math.round(reference.breakdown.baseSubtotalUsd * 100);
    const surchargeCents = Math.round(reference.breakdown.referenceImageSurchargeUsd * 100);
    return resultFromFacts({
      engineId: engine.id,
      currency,
      vendorSubtotalExactCents: Math.round(reference.subtotalUsd * 100),
      base: {
        seconds: durationSec,
        rate: reference.breakdown.ratePerSecondUsd,
        unit: 'sec',
        amountCents: baseAmountCents,
      },
      addons: surchargeCents > 0
        ? [{ type: 'reference_images_above_five', amountCents: surchargeCents }]
        : [],
      legacyRetailBasisExactCents,
      compatibilityProfileId: 'provider-reference-current',
      meta: {
        pricing_model: 'fal_h3_resolution_plus_reference_images',
        provider_cost_source: 'fal_minimax_h3_pricing',
        cost_breakdown_usd: reference.breakdown,
        mode,
        reference_image_count: reference.breakdown.referenceImageCount,
        paid_reference_image_count: reference.breakdown.paidReferenceImages,
        reference_image_surcharge_usd: reference.breakdown.referenceImageSurchargeUsd,
      },
    });
  }

  if (isLumaAgentsImageEngineId(engine.id) && (mode === 't2i' || mode === 'i2i')) {
    const addonReferenceImageCount =
      typeof context.addons?.reference_image_count === 'number' && Number.isFinite(context.addons.reference_image_count)
        ? context.addons.reference_image_count
        : 0;
    const referenceImageCount = context.referenceImageCount ?? addonReferenceImageCount;
    const reference = calculateLumaAgentsImageReferencePrice({ engineId: engine.id, mode, referenceImageCount });
    const presentedCents = Math.max(0, Math.ceil(reference.baseSubtotalUsd * 100 - 1e-9));
    return resultFromFacts({
      engineId: engine.id,
      currency,
      vendorSubtotalExactCents: reference.baseSubtotalUsd * 100,
      base: { seconds: 1, rate: reference.baseSubtotalUsd, unit: 'image', amountCents: presentedCents },
      compatibilityProfileId: 'provider-reference-current',
      meta: {
        pricing_model: 'fal_reference_plus_margin',
        provider_cost_source: 'fal_reference_price',
        cost_breakdown_usd: reference.breakdown,
        mode: reference.breakdown.mode,
        source_or_reference_image_count: reference.breakdown.source_or_reference_image_count,
        fal_reference_source: reference.breakdown.falReferenceSource,
      },
    });
  }

  if (isLumaRay32EngineId(engine.id) && isLumaRay32PublicMode(mode)) {
    const reference = calculateLumaRay32ReferencePrice({
      duration: context.durationOption ?? durationSec,
      resolution,
      hdr: booleanAddon(context.addons?.hdr),
      exrExport: booleanAddon(context.addons?.exr_export ?? context.addons?.exrExport),
    });
    const seconds = reference.breakdown.duration === '10s' ? 10 : 5;
    return resultFromFacts({
      engineId: engine.id,
      currency,
      vendorSubtotalExactCents: reference.baseSubtotalUsd * 100,
      base: {
        seconds,
        rate: Number((reference.baseSubtotalUsd / seconds).toFixed(4)),
        unit: 'sec',
        amountCents: Math.max(0, Math.ceil(reference.baseSubtotalUsd * 100 - 1e-9)),
      },
      compatibilityProfileId: 'provider-reference-current',
      meta: {
        pricing_model: 'fal_reference_plus_margin',
        provider_cost_source: 'fal_reference_price',
        cost_breakdown_usd: reference.breakdown,
        duration_label: reference.breakdown.duration,
        resolution: reference.breakdown.resolution,
        dynamic_range: reference.breakdown.dynamic_range,
        fal_reference_source: reference.breakdown.falReferenceSource,
      },
    });
  }

  if (isLumaRay32EngineId(engine.id) && (mode === 'v2v' || mode === 'reframe')) {
    const reference = calculateLumaRay32DirectPrice({
      mode,
      durationSec,
      duration: context.durationOption ?? durationSec,
      resolution,
      hdr: booleanAddon(context.addons?.hdr),
      exrExport: booleanAddon(context.addons?.exr_export ?? context.addons?.exrExport),
    });
    const seconds = reference.breakdown.durationSec;
    return resultFromFacts({
      engineId: engine.id,
      currency,
      vendorSubtotalExactCents: reference.baseSubtotalUsd * 100,
      base: {
        seconds,
        rate: Number((reference.baseSubtotalUsd / seconds).toFixed(4)),
        unit: 'sec',
        amountCents: Math.max(0, Math.ceil(reference.baseSubtotalUsd * 100 - 1e-9)),
      },
      compatibilityProfileId: 'provider-reference-current',
      meta: {
        pricing_model: 'fal_reference_interpolated_plus_margin',
        provider_cost_source: reference.breakdown.providerCostSource,
        cost_breakdown_usd: reference.breakdown,
        mode: reference.breakdown.mode,
        duration_label: reference.breakdown.duration,
        resolution: reference.breakdown.resolution,
        dynamic_range: reference.breakdown.dynamic_range,
      },
    });
  }

  if (isLumaRay2EngineId(engine.id) && isLumaRay2GenerateMode(mode)) {
    const durationInfo = getLumaRay2DurationInfo(context.durationOption ?? durationSec);
    const resolutionInfo = getLumaRay2ResolutionInfo(resolution);
    if (!durationInfo || !resolutionInfo) throw new Error(LUMA_RAY2_ERROR_UNSUPPORTED);
    const reference = calculateLumaRay2Price({
      engineId: engine.id === 'lumaRay2_flash' ? 'luma-ray2-flash' : 'luma-ray2',
      baseUsd: getLumaRay2BasePriceUsd(engine.id),
      duration: durationInfo.label,
      resolution: resolutionInfo.value,
      loop: normaliseLumaRay2Loop(context.loop),
    });
    const presentedCents = Math.max(0, Math.round(reference.baseSubtotalUsd * 100));
    return resultFromFacts({
      engineId: engine.id,
      currency,
      vendorSubtotalExactCents: presentedCents,
      base: {
        seconds: durationInfo.seconds,
        rate: Number((reference.breakdown.computed_total_usd / durationInfo.seconds).toFixed(4)),
        unit: 'sec',
        amountCents: presentedCents,
      },
      meta: {
        cost_breakdown_usd: reference.breakdown,
        duration_label: reference.breakdown.duration,
        resolution: reference.breakdown.resolution,
        duration_factor: reference.breakdown.duration_factor,
        resolution_factor: reference.breakdown.resolution_factor,
        loop: typeof reference.breakdown.loop === 'boolean' ? reference.breakdown.loop : undefined,
      },
    });
  }

  if (isLumaRay2EngineId(engine.id) && isLumaRay2EditMode(mode)) {
    const workflow: LumaRay2EditWorkflow = mode === 'reframe' ? 'reframe' : 'modify';
    const reference = calculateLumaRay2EditPrice({
      engineId: engine.id === 'lumaRay2_flash' ? 'luma-ray2-flash' : 'luma-ray2',
      workflow,
      durationSec,
      rateUsd: getLumaRay2EditRateUsd(engine.id, workflow),
    });
    const presentedCents = Math.max(0, Math.round(reference.baseSubtotalUsd * 100));
    return resultFromFacts({
      engineId: engine.id,
      currency,
      vendorSubtotalExactCents: presentedCents,
      base: {
        seconds: reference.breakdown.seconds,
        rate: reference.breakdown.rate_per_second_usd,
        unit: 'sec',
        amountCents: presentedCents,
      },
      meta: {
        cost_breakdown_usd: reference.breakdown,
        workflow: reference.breakdown.workflow,
        seconds: reference.breakdown.seconds,
        rate_per_second_usd: reference.breakdown.rate_per_second_usd,
      },
    });
  }

  if (isGptImage25EngineId(engine.id)) {
    const quality = normalizeGptImageQuality(context.quality, engine.id);
    const imageCount = Math.max(1, Math.round(durationSec));
    const price = calculateGptImage25ProviderPrice({
      mode: mode === 'i2i' ? 'i2i' : 't2i',
      imageSize: resolution,
      customImageSize: context.customImageSize,
      quality,
      outputCount: imageCount,
      referenceImageCount: context.referenceImageCount,
    });
    const { tier, outputUnitExactCents: unitExactCents, providerSubtotalExactCents } = price;
    const presentedCents = Math.ceil(price.outputSubtotalExactCents - 1e-9);
    return resultFromFacts({
      engineId: engine.id,
      currency,
      vendorSubtotalExactCents: providerSubtotalExactCents,
      base: {
        seconds: imageCount,
        rate: unitExactCents / 100,
        unit: 'image',
        amountCents: presentedCents,
      },
      addons: price.referenceSubtotalExactCents > 0
        ? [{ type: 'reference_images', amountCents: Math.ceil(price.referenceSubtotalExactCents - 1e-9) }]
        : [],
      meta: {
        pricing_model: 'gpt_image_2_5_quality_size',
        provider_cost_source: 'fal_gpt_image_2_5_pricing_table',
        billed_image_size: tier.billingKey,
        requested_image_size: tier.requestedKey,
        requested_image_width: tier.width,
        requested_image_height: tier.height,
        quality,
        base_unit_price_exact_cents: unitExactCents,
        reference_image_count: price.referenceImageCount,
        provider_reference_image_count: price.providerReferenceImageCount,
        included_reference_image_count: price.includedReferenceImageCount,
        additional_reference_image_count: price.additionalReferenceImageCount,
        paid_reference_image_count: price.additionalReferenceImageCount,
        reference_image_subtotal_exact_cents: price.referenceSubtotalExactCents,
        estimated_from_nearest_canonical: tier.estimatedFromNearestCanonical,
        source: 'fal.ai GPT Image 2.5 pricing table',
      },
    });
  }

  if (engine.id === 'gpt-image-2') {
    const quality = normalizeGptImage2Quality(context.quality);
    const tier = resolveGptImage2PricingTier(resolution, context.customImageSize);
    const imageCount = Math.max(1, Math.round(durationSec));
    const unitCents = tier.prices[quality];
    const vendorSubtotalCents = unitCents * imageCount;
    return resultFromFacts({
      engineId: engine.id,
      currency,
      vendorSubtotalExactCents: vendorSubtotalCents,
      base: { seconds: imageCount, rate: unitCents / 100, unit: 'image', amountCents: vendorSubtotalCents },
      meta: {
        pricing_model: 'gpt_image_2_quality_size',
        billed_image_size: tier.billingKey,
        requested_image_size: tier.requestedKey,
        requested_image_width: tier.width,
        requested_image_height: tier.height,
        quality,
        base_unit_price_cents: unitCents,
        estimated_from_nearest_canonical: tier.estimatedFromNearestCanonical,
        source: 'fal.ai GPT Image 2 pricing table',
      },
    });
  }

  if (isSeedance2TokenPricing(pricingDetails)) {
    const billingInputType =
      context.hasVideoInput === true ? 'video_input' : context.hasVideoInput === false ? 'no_video_input' : undefined;
    const reference = computeSeedance2TokenQuote({
      details: pricingDetails,
      durationSec,
      resolution,
      aspectRatio: context.aspectRatio,
      billingInputType,
    });
    return resultFromFacts({
      engineId: engine.id,
      currency,
      vendorSubtotalExactCents: reference.legacyRetailBasisUsd * 100,
      base: {
        seconds: durationSec,
        rate: reference.legacyRetailBasisPerSecondUsd,
        unit: 'sec',
        amountCents: roundUsdUpToCents(reference.legacyRetailBasisUsd),
      },
      compatibilityProfileId: 'provider-reference-current',
      meta: {
        pricing_model: 'byteplus_tokens',
        legacy_retail_basis_source: 'byteplus_modelark_pricing_config',
        billed_resolution: resolution,
        billed_aspect_ratio: reference.aspectRatio,
        output_width: reference.width,
        output_height: reference.height,
        frame_rate: reference.frameRate,
        token_count: Number(reference.tokenCount.toFixed(3)),
        provider_tokens_estimated: Number(reference.tokenCount.toFixed(3)),
        legacy_retail_basis_usd: reference.legacyRetailBasisUsd,
        legacy_retail_basis_per_second_usd: reference.legacyRetailBasisPerSecondUsd,
        legacy_retail_unit_price_usd_per_1k_tokens: reference.legacyRetailUnitPriceUsdPer1kTokens,
        byteplus_billing_input_type: billingInputType,
        pricing_source: pricingDetails.tokenPricing.pricingSource,
        rounding: pricingDetails.tokenPricing.rounding ?? 'ceil_cent',
      },
    });
  }

  const pricedEngine = applyEnginePricingOverride(engine, pricingDetails);
  let definition = buildPricingDefinition(pricedEngine) ?? getPricingKernel().getDefinition(engine.id) ?? null;
  if (!definition) throw new Error(`Pricing definition not found for engine ${engine.id}`);
  if (!definition.resolutionMultipliers[resolution] && pricingDetails?.perSecondCents?.byResolution?.[resolution]) {
    const perSecond = pricingDetails.perSecondCents.byResolution[resolution];
    if (typeof perSecond === 'number' && definition.baseUnitPriceCents > 0) {
      definition = {
        ...definition,
        resolutionMultipliers: {
          ...definition.resolutionMultipliers,
          [resolution]: perSecond / definition.baseUnitPriceCents,
        },
      };
    }
  }
  const factualDefinition = {
    ...definition,
    currency,
  };
  const definitionInput = {
    durationSec,
    resolution,
    mode,
    ...(typeof context.inputAudioDurationSec === 'number'
      ? { inputAudioDurationSec: context.inputAudioDurationSec }
      : {}),
    ...(typeof context.referenceImageCount === 'number'
      ? { referenceImageCount: context.referenceImageCount }
      : {}),
    ...(context.addons ? { addons: context.addons } : {}),
  };
  let definitionFacts = isHappyWanEngineId(engine.id)
    ? computeHappyWanPricingFacts(factualDefinition, { ...definitionInput, inputVideoDurationSec: context.inputVideoDurationSec,
      hasVideoInput: context.hasVideoInput, durationOption: context.durationOption })
    : computePricingDefinitionFacts(factualDefinition, definitionInput);
  if (isWan3EngineId(engine.id)) {
    definitionFacts = withWan3InputVideoPricing(definitionFacts, context);
  }
  return resultFromFacts({
    engineId: engine.id,
    currency,
    vendorSubtotalExactCents: definitionFacts.vendorSubtotalExactCents,
    base: definitionFacts.base,
    addons: definitionFacts.addons,
    meta: definitionFacts.meta,
    factsMetadata: {
      manualTariffAudioKey: definition.addons?.audio_off ? 'audio_off' : definition.addons?.audio ? 'audio' : null,
      ...(context.mode && definition.referenceImages?.modes.includes(context.mode)
        ? { manualTariffReferenceImageCount: context.referenceImageCount } : {}),
    },
  });
}

/** The factual owner identifies whether requested orientation changes the billing amount. */
export function buildBillingPricingFacts(context: PricingContext, pricingDetails: EnginePricingDetails | undefined, currency: string): BillingPricingFacts {
  const operation = normalizeVideoOperation(context.engine.id, context.mode ?? 't2v', context.operation);
  if (operation !== context.operation) context = { ...context, operation };
  const engine = applyEngineVariantPricing(context.engine, context.mode);
  const effectiveContext = normalizeSeedancePricingContext(engine === context.engine ? context : { ...context, engine });
  const details = engine === context.engine ? pricingDetails : engine.pricingDetails;
  const result = buildBillingPricingFactsInternal(effectiveContext, details, currency);
  if (usesOperationReferenceSettlement(context.engine.id, context.mode ?? 't2v', context.operation)) {
    result.meta = { ...result.meta, supplierReferenceSettlementRounding: 'nearest',
      supplierReferenceExactCents: result.facts.vendorSubtotalExactCents, effective_supplier_charge_verified: false };
  }
  const identityFacts = { ...result.meta, ...result.facts.metadata };
  const tokenBreakdown = engine.id === 'gemini-omni-flash'
    ? result.meta.cost_breakdown_usd as { outputTokens: number; inputImageTokens: number; inputVideoTokens: number } : undefined;
  const billedAspect = isSeedance2TokenPricing(details)
    ? resolveSeedance2TariffAspectRatio(details, effectiveContext.resolution, effectiveContext.aspectRatio) : null;
  if (billedAspect !== null && typeof billedAspect !== 'string') throw new Error('Priced aspect dimensions are unavailable');
  result.facts.metadata = { ...result.facts.metadata, manualTariffAspectRatio: billedAspect,
    ...(tokenBreakdown ? { manualTariffOutputTokens: tokenBreakdown.outputTokens,
      manualTariffInputTokens: tokenBreakdown.inputImageTokens + tokenBreakdown.inputVideoTokens } : {}),
    manualTariffDurationSec: result.facts.unit === 'sec' ? result.facts.quantity : context.durationSec,
    manualTariffAudio: projectManualTariffAudio(effectiveContext, identityFacts),
    manualTariffVoiceControl: result.addons.some(addon => addon.type === 'voice_control'),
    manualTariffDynamicRange: isLumaRay32EngineId(engine.id)
      ? (result.meta.cost_breakdown_usd as { dynamic_range?: unknown } | undefined)?.dynamic_range ?? 'sdr' : null,
    manualTariffMedia: projectManualTariffMedia(effectiveContext, details, identityFacts) };
  return result;
}
