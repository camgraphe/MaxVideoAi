import { quoteNewSeedreamListCost, type SeedreamListModel } from '@/lib/image/seedream-pricing';
import type { BytePlusSeedancePricingProfileKey } from '@/server/video-providers/byteplus-modelark-profiles';

/** Public ModelArk list prices. Account discounts and invoices have separate provenance. */
export const BYTEPLUS_MODELARK_LIST_PRICE_SOURCE = {
  url: 'https://docs.byteplus.com/en/docs/ModelArk/1544106',
  checkedAt: '2026-09-28',
  currency: 'USD',
} as const;

export const BYTEPLUS_SEEDANCE_25_FLASH_LIST_PRICE_SOURCE = {
  url: 'https://console.byteplus.com/ark/region:ap-southeast-1/docs/model-pricing',
  checkedAt: '2026-11-13', currency: 'USD',
} as const;

export const BYTEPLUS_SEEDANCE_25_4K_LIST_PRICE_SOURCE = {
  url: 'https://docs.byteplus.com/en/docs/ModelArk/model-pricing',
  checkedAt: '2026-11-17', currency: 'USD',
} as const;

export const BYTEPLUS_SEEDANCE_26_LIST_PRICE_SOURCE = {
  url: 'https://console.byteplus.com/ark/region%3Aap-southeast-1/docs/model-pricing',
  checkedAt: '2026-12-18', currency: 'USD',
} as const;

type VideoRate = Readonly<{ noVideoInput: number; videoInput: number }>;
type VideoProfile = BytePlusSeedancePricingProfileKey;

const LIMITED_CAMPAIGN = {
  startsAt: '2026-08-07T06:00:00.000Z',
  endsAt: '2026-10-07T06:00:00.000Z',
  status: 'published_temporary_promotion' as const,
};

const VIDEO_RATES_USD_PER_1K_TOKENS: Readonly<Record<Exclude<VideoProfile, 'seedance15'>, Readonly<Record<string, VideoRate>>>> = {
  standard: {
    '480p': { noVideoInput: 0.007, videoInput: 0.0043 },
    '720p': { noVideoInput: 0.007, videoInput: 0.0043 },
    '1080p': { noVideoInput: 0.0077, videoInput: 0.0047 },
    '4k': { noVideoInput: 0.004, videoInput: 0.0024 },
  },
  fast: {
    '480p': { noVideoInput: 0.0056, videoInput: 0.0033 },
    '720p': { noVideoInput: 0.0056, videoInput: 0.0033 },
  },
  mini: {
    '480p': { noVideoInput: 0.0035, videoInput: 0.0021 },
    '720p': { noVideoInput: 0.0035, videoInput: 0.0021 },
  },
  seedance25Flash: {
    '480p': { noVideoInput: 0.007, videoInput: 0.0043 },
    '720p': { noVideoInput: 0.007, videoInput: 0.0043 },
  },
  seedance25: {
    '4k': { noVideoInput: 0.0047, videoInput: 0.0029 },
    '480p': { noVideoInput: 0.0107, videoInput: 0.0064 },
    '720p': { noVideoInput: 0.0107, videoInput: 0.0064 },
    '1080p': { noVideoInput: 0.0117, videoInput: 0.007 },
  },
  seedance26: {
    '720p': { noVideoInput: 0.0117, videoInput: 0.007 },
    '1080p': { noVideoInput: 0.0128, videoInput: 0.0077 },
    '4k': { noVideoInput: 0.0052, videoInput: 0.0032 },
  },
  seedance26Flash: {
    '720p': { noVideoInput: 0.0047, videoInput: 0.0028 },
    '1080p': { noVideoInput: 0.0042, videoInput: 0.0025 },
  },
};

function videoListSource(profile: VideoProfile, resolution: string) {
  if (profile === 'seedance26' || profile === 'seedance26Flash') return BYTEPLUS_SEEDANCE_26_LIST_PRICE_SOURCE;
  if (profile === 'seedance25' && resolution.toLowerCase() === '4k') return BYTEPLUS_SEEDANCE_25_4K_LIST_PRICE_SOURCE;
  if (profile === 'seedance25Flash') return BYTEPLUS_SEEDANCE_25_FLASH_LIST_PRICE_SOURCE;
  return BYTEPLUS_MODELARK_LIST_PRICE_SOURCE;
}

export function getBytePlusVideoListRate(input: {
  profile: VideoProfile;
  resolution: string;
  billingInputType: 'no_video_input' | 'video_input';
  generateAudio?: boolean;
}) {
  if (input.profile === 'seedance15') {
    if (!['480p', '720p', '1080p'].includes(input.resolution.toLowerCase())) {
      throw new Error(`Unsupported BytePlus seedance15 resolution: ${input.resolution}`);
    }
    return {
      unitPriceUsdPer1kTokens: getSeedance15ListRate({
        audio: input.generateAudio !== false,
        step: 'normal',
      }).unitPriceUsdPer1kTokens,
      unit: 'USD / 1,000 tokens' as const,
      status: 'published_list' as const,
      source: BYTEPLUS_MODELARK_LIST_PRICE_SOURCE,
      promotion: null,
      effectiveUnitPriceUsdPer1kTokens: null,
    };
  }
  const rates = VIDEO_RATES_USD_PER_1K_TOKENS[input.profile][input.resolution.toLowerCase()];
  if (!rates) throw new Error(`Unsupported BytePlus ${input.profile} resolution: ${input.resolution}`);
  const unitPriceUsdPer1kTokens = input.billingInputType === 'video_input' ? rates.videoInput : rates.noVideoInput;
  const promotionFactor = input.profile === 'fast' ? 0.75 : input.profile === 'mini' ? 0.4 : null;
  return {
    unitPriceUsdPer1kTokens,
    unit: 'USD / 1,000 tokens' as const,
    status: 'published_list' as const,
    source: videoListSource(input.profile, input.resolution),
    promotion: promotionFactor === null ? null : {
      unitPriceUsdPer1kTokens: Number((unitPriceUsdPer1kTokens * promotionFactor).toFixed(9)),
      ...LIMITED_CAMPAIGN,
    },
    effectiveUnitPriceUsdPer1kTokens: null,
  };
}

/** The public campaign is evidence, not a confirmed account-specific invoice rate. */
export function getPublishedPromotionAt(
  rate: ReturnType<typeof getBytePlusVideoListRate>,
  at: string,
) {
  const instant = Date.parse(at);
  if (!Number.isFinite(instant) || !rate.promotion) return null;
  return instant >= Date.parse(rate.promotion.startsAt) && instant < Date.parse(rate.promotion.endsAt)
    ? rate.promotion
    : null;
}

export function getSeedance15ListRate(input: { audio: boolean; step: 'normal' | 'draft' | 'final' }) {
  return {
    unitPriceUsdPer1kTokens: input.audio ? 0.0024 : 0.0012,
    tokenMultiplier: input.step === 'draft' ? (input.audio ? 0.6 : 0.7) : 1,
    effectiveUnitPriceUsdPer1kTokens: null,
  };
}

/** Draft and the selected final resolution are separately billed tasks. */
export function getSeedance25StepListRate(input: {
  step: 'draft' | 'final';
  resolution?: string;
  billingInputType: 'no_video_input' | 'video_input';
}) {
  const resolution = input.resolution ?? (input.step === 'draft' ? '480p' : '1080p');
  if (input.step === 'draft' ? resolution !== '480p' : !['1080p', '4k'].includes(resolution)) {
    throw new Error('Unsupported Seedance workflow resolution.');
  }
  return {
    ...getBytePlusVideoListRate({ profile: 'seedance25', resolution, billingInputType: input.billingInputType }),
    resolution,
    billing: 'separate_task' as const,
  };
}

/** Estimates a successful Seedream generation from actual output pixel counts. */
export function quoteSeedreamListCost(input: {
  model: SeedreamListModel;
  outputPixels: number[];
  inputImages: number;
}) {
  if (input.model === 'flash' || input.model === '5.5') return quoteNewSeedreamListCost(input as typeof input & { model: 'flash' | '5.5' });
  if (!Number.isSafeInteger(input.inputImages) || input.inputImages < 0 ||
      input.outputPixels.some((pixels) => !Number.isSafeInteger(pixels) || pixels < 1)) {
    throw new Error('Invalid Seedream usage.');
  }
  const outputUsd = input.outputPixels.reduce((total, pixels) => {
    if (input.model === 'lite') return total + 0.035;
    return total + (pixels <= 2_610_000 ? 0.045 : 0.09);
  }, 0);
  const inputUsd = input.model === 'pro' && input.outputPixels.length > 0
    ? Math.max(0, input.inputImages - 1) * 0.003
    : 0;
  return {
    outputUsd: Number(outputUsd.toFixed(6)),
    inputUsd: Number(inputUsd.toFixed(6)),
    totalUsd: Number((outputUsd + inputUsd).toFixed(6)),
    effectiveUsd: null,
    status: 'published_list' as const,
    source: BYTEPLUS_MODELARK_LIST_PRICE_SOURCE,
  };
}
