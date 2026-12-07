import {
  computePricingDefinitionFacts,
  type PricingDefinitionFacts,
  type PricingDefinitionFactsInput,
  type PricingEngineDefinition,
  type ManualTariffPrice,
  type ManualTariffSelector,
} from '@maxvideoai/pricing';

import {
  isHappyWanEngineId, isHappyWanMode, isHappyWanSourceDuration, HAPPYWAN_RESOLUTIONS,
} from '@/lib/happywan';

type HappyWanPricingInput = PricingDefinitionFactsInput & {
  durationOption?: string | number | null;
  hasVideoInput?: boolean;
  inputVideoDurationSec?: number;
};

function validatedSeconds(input: HappyWanPricingInput) {
  const mode = input.mode ?? 't2v';
  const outputSeconds = input.durationSec;
  const inputSeconds = input.inputVideoDurationSec ?? 0;
  if (!isHappyWanMode(mode) || !HAPPYWAN_RESOLUTIONS.some((resolution) => resolution === input.resolution)) {
    throw new Error('Unsupported HappyWan pricing mode or resolution.');
  }
  if (!isHappyWanSourceDuration(outputSeconds) || input.durationOption === 'auto' ||
    (mode !== 'v2v' && !Number.isInteger(outputSeconds))) {
    throw new Error('HappyWan requires 2–45 seconds of explicit or verified output duration.');
  }
  if ((inputSeconds !== 0 && !isHappyWanSourceDuration(inputSeconds)) ||
    (input.hasVideoInput !== undefined && input.hasVideoInput !== (inputSeconds > 0)) ||
    ((mode === 't2v' || mode === 'i2v') && inputSeconds > 0) ||
    ((mode === 'v2v' || mode === 'extend') && inputSeconds === 0) ||
    (mode === 'v2v' && inputSeconds < outputSeconds)) {
    throw new Error('HappyWan requires valid input-video seconds including the full source.');
  }

  return { mode, outputSeconds, inputSeconds };
}

export function happyWanPricesInputVideo(mode: string): boolean {
  return ['ref2v', 'v2v', 'extend'].includes(mode);
}

export function continuousHappyWanTariffSelector(selector: ManualTariffSelector): ManualTariffSelector | null {
  if (!isHappyWanEngineId(selector.engineId)) return null;
  validatedSeconds({
    mode: selector.mode, resolution: selector.resolution, durationSec: Number(selector.durationSec),
    inputVideoDurationSec: Number(selector.inputVideoDurationSec ?? 0),
  });
  return {
    ...selector, durationSec: 'continuous',
    ...(happyWanPricesInputVideo(selector.mode) ? { inputVideoDurationSec: 'continuous' } : {}),
  };
}

export function assertHappyWanTariffPrice(
  mode: string, price: ManualTariffPrice, supplier?: { outputCentsPerSecond: number; inputCentsPerSecond: number },
): void {
  const withInput = happyWanPricesInputVideo(mode);
  if (price.kind !== 'unit_terms' || price.rounding !== 'up' || price.terms.length !== (withInput ? 2 : 1)) {
    throw new Error('HappyWan requires separate, rounded-up output and applicable input second rates.');
  }
  const output = price.terms.find(term => term.unit === 'output_seconds');
  const input = price.terms.find(term => term.unit === 'input_video_seconds');
  if (!output || (withInput && !input) || price.terms.some(term =>
    Object.keys(term).some(key => key !== 'unit' && key !== 'centsPerUnit')
    || !Number.isFinite(term.centsPerUnit) || term.centsPerUnit <= 0)) {
    throw new Error('HappyWan requires a positive rate for every billed kind of second.');
  }
  if (supplier && (output.centsPerUnit < supplier.outputCentsPerSecond ||
    (input && input.centsPerUnit < supplier.inputCentsPerSecond))) {
    throw new Error('HappyWan rates must cover both supplier components.');
  }
}

export function computeHappyWanPricingFacts(
  definition: PricingEngineDefinition,
  input: HappyWanPricingInput,
): PricingDefinitionFacts {
  const { mode, outputSeconds, inputSeconds } = validatedSeconds(input);

  // Edit follows the verified source length, including fractions of a second.
  const output = computePricingDefinitionFacts(mode === 'v2v'
    ? { ...definition, durationSteps: { ...definition.durationSteps, step: 0 } }
    : definition, input);
  const inputRateUsd = output.base.rate * (definition.engineId === 'happywan-prime' ? 0.6 : 1);
  const inputExactCents = Math.round(inputSeconds * inputRateUsd * 100_000) / 1000;

  return {
    ...output,
    vendorSubtotalExactCents: Math.round((output.vendorSubtotalExactCents + inputExactCents) * 1000) / 1000,
    addons: inputExactCents > 0
      ? [...output.addons, { type: 'input_video_duration', amountCents: inputExactCents }]
      : output.addons,
    meta: {
      ...output.meta,
      pricing_model: 'happywan_input_plus_output_duration',
      provider_cost_source: 'fal_happywan_catalog_2026-12-07',
      output_duration_sec: outputSeconds,
      input_video_duration_sec: inputSeconds,
      input_video_rate_usd: inputRateUsd,
      input_video_subtotal_exact_cents: inputExactCents,
    },
  };
}
