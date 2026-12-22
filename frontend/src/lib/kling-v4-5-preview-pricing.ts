import type { KLING_V45_RESOLUTIONS } from '@/config/fal-engines/kling-v4-5-preview';
import type { PricingContext } from './pricing-context';

type Resolution = typeof KLING_V45_RESOLUTIONS[number];
const milliUsdPerSecond = { '480p': 66, '1080p': 246 } satisfies Record<Resolution, number>;

export const KLING_V45_SUPPLIER_CENTS_PER_SECOND = {
  '480p': milliUsdPerSecond['480p'] / 10,
  '1080p': milliUsdPerSecond['1080p'] / 10,
};
export const KLING_V45_LIST_CHECKED_AT = '2026-12-22';

/** Both fal routes bill generated seconds only. A closing frame stays in image-to-video. */
export function klingV45PricingUsage(context: PricingContext, currency: string) {
  const { mode, resolution, durationSec, durationOption, engine, addons } = context;
  const maxImages = mode === 'i2v' ? 2 : 0;
  if (currency !== 'USD' || (mode !== 't2v' && mode !== 'i2v')
    || (resolution !== '480p' && resolution !== '1080p')
    || !engine.modes.includes(mode) || !engine.resolutions.includes(resolution)
    || !Number.isInteger(durationSec) || durationSec < 3 || durationSec > 45
    || (durationOption != null && String(durationOption) !== String(durationSec))
    || (context.aspectRatio != null && !engine.aspectRatios.some(ratio => ratio === context.aspectRatio))
    || context.workflowStep || context.operation || context.hasVideoInput || (context.inputVideoDurationSec ?? 0) !== 0
    || context.inheritedDurationSec !== undefined || context.inputAudioDurationSec !== undefined
    || context.seedanceEditSource !== undefined || context.seedanceSourceAspectRatio !== undefined
    || context.quality != null || context.complexity != null || context.customImageSize != null || context.loop
    || context.thinkingLevel != null || context.maxOutputTokens !== undefined || context.systemInstruction !== undefined
    || context.enableWebSearch || context.enableImageSearch
    || context.referenceTokenBudget !== undefined || context.verifiedReferenceTokenCount !== undefined
    || [context.inputImageCount, context.referenceImageCount].some(count =>
      count !== undefined && (!Number.isSafeInteger(count) || count < 0 || count > maxImages))
    || Object.entries(addons ?? {}).some(([key, enabled]) =>
      enabled !== undefined && (key === 'audio' ? enabled !== true : enabled !== false))) {
    throw new Error('Unsupported Kling 4.5 Preview tariff selection.');
  }
  const rate = milliUsdPerSecond[resolution];
  const total = durationSec * rate;
  const sourceUrl = `https://fal.ai/models/kling/v4.5-preview/${mode === 't2v' ? 'text-to-video' : 'image-to-video'}`;
  return {
    supplierExactCents: total / 10,
    rateUsd: rate / 1000,
    amountUsd: total / 1000,
    sourceUrl,
    meta: {
      pricing_model: 'kling_v4_5_preview_fal_public_list',
      provider_cost_source: sourceUrl,
      provider_cost_checked_at: KLING_V45_LIST_CHECKED_AT,
      providerCostKind: 'published_list_estimate',
      providerCostListUsd: total / 1000,
      effective_supplier_charge_verified: false,
      output_resolution: resolution,
      output_duration_sec: durationSec,
      billable_seconds: durationSec,
      has_video_input: false,
    },
  };
}
