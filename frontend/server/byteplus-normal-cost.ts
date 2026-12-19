import { isNewSeedreamEngineId, seedreamListModelForEngine, seedreamNewModelPricingUsage } from '@/lib/image/seedream-pricing';
import type { PricingContext } from '@/lib/pricing-context';
import { isSeedance2TokenPricing } from '@/lib/seedance-2-pricing';
import { resolveSeedreamProviderSize, seedreamPricingInputCount } from '@/lib/image/seedream';
import { ENV } from '@/lib/env';
import { resolveBytePlusSeedanceRouteProfile } from '@/server/video-providers/byteplus-modelark-profile-policy';
import { getBytePlusVideoListRate, quoteSeedreamListCost } from './byteplus-list-tariff';
import { signedBytePlusContractCost } from './byteplus-account-contract';
import { estimateBytePlusBillableTokens } from './byteplus-accounting';
import { isSeedance25LasInputPricing, isSeedance25EditInputPricing, quoteSeedance25LasListCost } from './byteplus-las-tariff';
import { normalizeSeedancePricingContext } from '@/lib/seedance-option-pricing';
import { isSeedance26EngineId } from '@/lib/seedance-model-variants';

type NormalUsage = {
  engineId: string;
  resolution: string;
  transport?: 'modelark' | 'las';
  outputDurationSec?: number;
  inputVideoDurationSec?: number;
  billingInputType?: 'no_video_input' | 'video_input';
  videoTokens?: number | null;
  outputPixels?: number[];
  inputImages?: number;
};
const VIDEO_PROFILES = { 'seedance-2-0': 'standard', 'seedance-2-0-fast': 'fast',
  'seedance-2-0-mini': 'mini', 'seedance-2-5': 'seedance25', 'seedance-2-5-flash': 'seedance25Flash',
  'seedance-2-6': 'seedance26', 'seedance-2-6-flash': 'seedance26Flash' } as const;

/** The same dated normal-task LIST estimate serves admin comparison and manual settlement. */
export function bytePlusNormalListCost(usage: NormalUsage) {
  try {
    if (usage.transport === 'las') {
      return usage.engineId === 'seedance-2-5' && usage.billingInputType === 'video_input'
        ? quoteSeedance25LasListCost({ resolution: usage.resolution,
          outputDurationSec: usage.outputDurationSec ?? NaN, inputVideoDurationSec: usage.inputVideoDurationSec }) : null;
    }
    if (seedreamListModelForEngine(usage.engineId)) {
      if (!usage.outputPixels?.length || usage.inputImages == null) return null;
      const list = quoteSeedreamListCost({ model: seedreamListModelForEngine(usage.engineId)!,
        outputPixels: usage.outputPixels, inputImages: usage.inputImages });
      return { amountUsd: list.totalUsd, unitPriceUsdPer1kTokens: null,
        sourceUrl: list.source.url, checkedAt: list.source.checkedAt };
    }
    const profile = VIDEO_PROFILES[usage.engineId as keyof typeof VIDEO_PROFILES];
    if (!profile || !usage.billingInputType || !Number.isFinite(usage.videoTokens) || !usage.videoTokens || usage.videoTokens < 0) return null;
    const rate = getBytePlusVideoListRate({ profile, resolution: usage.resolution, billingInputType: usage.billingInputType });
    return { amountUsd: Number((usage.videoTokens * rate.unitPriceUsdPer1kTokens / 1000).toFixed(6)),
      unitPriceUsdPer1kTokens: rate.unitPriceUsdPer1kTokens, sourceUrl: rate.source.url, checkedAt: rate.source.checkedAt };
  } catch { return null; }
}

/** Factual cost only: never derive a customer tariff from the supplier discount. */
export function normalBytePlusSupplierCost(context: PricingContext, at: string) {
  context = normalizeSeedancePricingContext(context);
  const { engine, resolution, mode } = context;
  if (isSeedance26EngineId(engine.id) && (context.workflowStep || (mode && !engine.modes.includes(mode)))) return null;
  const declared = engine.providerMeta?.provider;
  const image = seedreamListModelForEngine(engine.id) !== null;
  if (image ? declared !== 'byteplus_modelark' : !resolveBytePlusSeedanceRouteProfile(engine.id, declared)) return null;
  if (!context.workflowStep && isSeedance25LasInputPricing(engine.id, mode)) {
    const usage: NormalUsage = { engineId: engine.id, resolution, transport: 'las', billingInputType: 'video_input',
      outputDurationSec: context.durationSec, inputVideoDurationSec: context.inputVideoDurationSec };
    const list = context.hasVideoInput === false ? null : bytePlusNormalListCost(usage);
    if (!list) return null;
    return { amountUsd: list.amountUsd, listAmountUsd: list.amountUsd, kind: 'published_list_estimate' as const,
      source: 'BytePlus LAS Enhanced published LIST', sourceUrl: list.sourceUrl, checkedAt: list.checkedAt,
      contract: undefined, usage };
  }
  const usage: NormalUsage = { engineId: engine.id, resolution,
    ...(!context.workflowStep && isSeedance25EditInputPricing(engine.id, mode) ? { transport: 'modelark' as const } : {}) };
  if (image && isNewSeedreamEngineId(engine.id)) {
    let pricing;
    try { pricing = seedreamNewModelPricingUsage(context); } catch { return null; }
    usage.outputPixels = [pricing.outputPixels];
    usage.inputImages = pricing.inputImages;
  } else if (image) {
    const quantity = context.durationSec;
    const dimensions = /^(\d+)x(\d+)$/.exec(resolveSeedreamProviderSize(resolution, context.aspectRatio));
    if (!dimensions || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 15) return null;
    usage.outputPixels = Array.from({ length: quantity }, () => Number(dimensions[1]) * Number(dimensions[2]));
    usage.inputImages = seedreamPricingInputCount(context);
  } else {
    if (!isSeedance2TokenPricing(engine.pricingDetails)) return null;
    usage.billingInputType = typeof context.hasVideoInput === 'boolean'
      ? context.hasVideoInput ? 'video_input' : 'no_video_input'
      : mode === 'v2v' || mode === 'extend' ? 'video_input'
      : mode === 't2v' || mode === 'i2v' ? 'no_video_input' : undefined;
    if (!usage.billingInputType) return null;
    usage.videoTokens = estimateBytePlusBillableTokens({ engineId: engine.id, resolution,
      durationSec: context.durationSec, aspectRatio: context.aspectRatio,
      billingInputType: usage.billingInputType, inputVideoDurationSec: context.inputVideoDurationSec })?.tokenCount;
  }
  const list = bytePlusNormalListCost(usage);
  if (!list) return null;
  const contract = signedBytePlusContractCost({ ...usage, executionProvider: 'byteplus_modelark',
    accountContractRegion: ENV.BYTEPLUS_ARK_REGION, step: context.workflowStep ?? 'normal' }, { ...list, status: 'published_list_estimate' }, at);
  return { amountUsd: contract?.amountUsd ?? list.amountUsd, listAmountUsd: list.amountUsd,
    kind: contract ? 'signed_contract_estimate' as const : 'published_list_estimate' as const,
    source: contract?.source ?? 'BytePlus ModelArk published LIST', sourceUrl: list.sourceUrl,
    checkedAt: list.checkedAt, contract: contract?.contract, usage };
}
