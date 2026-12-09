import {
  NANO_BANANA_3_MAX_OUTPUT_TOKENS, assertNanoBanana3Scenario, normalizeNanoBanana3Settings,
} from './nano-banana-3';

export const NANO_BANANA_3_RATES_CHECKED_AT = '2026-12-09';
const imageOutputTokens = { '1k': 1120, '2k': 1680, '4k': 3780 } as const;

/** Google Standard/global list image components. Text and reasoning usage is metered separately. */
export function calculateNanoBanana3ListImageComponents(input: {
  resolution: string;
  durationSec: number;
  mode?: string;
  referenceImageCount?: number;
  aspectRatio?: string | null;
}, currency: string) {
  if (currency !== 'USD') throw new Error('Nano Banana 3 supplier facts require USD.');
  const { resolution } = normalizeNanoBanana3Settings(input);
  assertNanoBanana3Scenario({ ...input, outputCount: input.durationSec });
  const providerOutputImageTokens = imageOutputTokens[resolution];
  const providerInputImageTokens = (input.referenceImageCount ?? 0) * 1120;
  const partialListUsd = (providerOutputImageTokens * 30 + providerInputImageTokens * 1.5) / 1_000_000;
  return {
    partialListUsd,
    meta: {
      providerCostKind: 'partial-list-image-components',
      providerCostIncomplete: true,
      providerListImageComponentsUsd: partialListUsd,
      providerInvoiceCostUsd: null,
      providerCostSourceUrl: 'https://cloud.google.com/model-garden/pricing',
      providerCostCheckedAt: NANO_BANANA_3_RATES_CHECKED_AT,
      providerConfiguredOutputTokenLimit: NANO_BANANA_3_MAX_OUTPUT_TOKENS,
      providerOutputImageTokens,
      providerInputImageTokens,
      effective_supplier_charge_verified: false,
    },
  };
}
