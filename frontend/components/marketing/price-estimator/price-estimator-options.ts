import { isSeedance26EngineId } from '@/lib/seedance-model-variants';
import { isHappyWanEngineId } from '@/lib/happywan';
import { MAGI_2_ID } from '@/lib/magi-2';
import { isNewSeedreamEngineId, quoteNewSeedreamListCost } from '@/lib/image/seedream-pricing';
import type { EngineAvailability, EngineCaps, EngineInputField, Mode } from '@/types/engines';
import type { PricingKernel } from '@maxvideoai/pricing';
import { getPartnerByEngineId } from '@/lib/brand-partners';
import { listFalEngines, type FalEngineEntry } from '@/config/falEngines';
import { buildPublicUnitPricingFacts } from '@/lib/pricing-public-facts';
import { quotePublicPricing } from '@/lib/pricing-public-quote';
import type { PricingRuleLite } from '@/lib/pricing-rules';
import { buildPricingDefinition } from '@/lib/pricing-definition';
import { formatResolutionLabel } from '@/lib/resolution-labels';
import { GPT_IMAGE_2_5_PRICE_TABLE_EXACT_CENTS, type GptImage25Quality } from '@/lib/image/gptImage2';
import { NANO21_ENGINE_ID } from '@/lib/nano-banana-2-1';
import { calculateNano21ListImageComponents } from '@/lib/nano-banana-2-1-pricing';
import customerTariffs from '../../../config/customer-tariffs.json';

export type MemberTier = 'Member' | 'Plus' | 'Pro';

export interface EngineOption {
  id: string;
  label: string;
  description: string;
  minDuration: number;
  maxDuration: number;
  durationOptions: Array<{ value: number; label: string }>;
  defaultDuration: number;
  resolutions: Array<{ value: string; label: string; rate: number | null; providerRate: number }>;
  currency: string;
  availability: EngineAvailability;
  availabilityLink?: string | null;
  showResolution: boolean;
  rateUnit?: string;
  audioIncluded: boolean;
  audioToggle: boolean;
  audioAddonKey?: string | null;
  pricingEngineId: string;
  pricingEngineCaps?: EngineCaps;
  sortIndex: number;
  baseEngineId: string;
  showDuration: boolean;
}

type EngineOptionOverrides = {
  idOverride?: string;
  labelOverride?: string;
  descriptionOverride?: string;
  pricingEngineId?: string;
  sortIndexOverride?: number;
  showDuration?: boolean;
};

export const MEMBER_ORDER: MemberTier[] = ['Member', 'Plus', 'Pro'];
export const FAL_ENGINE_REGISTRY = listFalEngines();
export const FAL_ENGINE_META_BY_ID = new Map(FAL_ENGINE_REGISTRY.map((entry) => [entry.id, entry]));
export const FAL_ENGINE_DISCOVERY_RANK = new Map(
  FAL_ENGINE_REGISTRY.map((entry) => [entry.id, entry.surfaces.app.discoveryRank ?? Number.MAX_SAFE_INTEGER])
);
export const SUPPORTED_MODES = new Set<Mode>(['t2v', 'i2v', 't2i', 'i2i']);

const MIN_DURATION_SEC = 2;
const FAL_ENGINE_ORDER = new Map<string, number>(FAL_ENGINE_REGISTRY.map((entry, index) => [entry.id, index]));
const GPT_IMAGE_25_ESTIMATOR_QUALITIES: GptImage25Quality[] = ['low', 'medium', 'high', 'xhigh', 'max'];
const GPT_IMAGE_25_ESTIMATOR_RATES = Object.entries(GPT_IMAGE_2_5_PRICE_TABLE_EXACT_CENTS).flatMap(
  ([size, prices]) => GPT_IMAGE_25_ESTIMATOR_QUALITIES.map((quality) => ({
    value: `${size}-${quality}`,
    label: `${size.replace('x', ' x ')} · ${quality === 'xhigh' ? 'XHigh' : `${quality[0].toUpperCase()}${quality.slice(1)}`}`,
    rate: prices[quality] / 100,
  }))
);
const PER_IMAGE_ENGINE_CONFIG = new Map<
  string,
  { rates: Array<{ value: string; label: string; rate: number }> }
>([
  [NANO21_ENGINE_ID, { rates: ['1k', '2k', '4k'].map(value => ({ value, label: value.toUpperCase(),
    // Only the known LIST image component; this is not the provider invoice.
    rate: calculateNano21ListImageComponents({ resolution: value, mode: 't2i', durationSec: 1 }, 'USD').partialListUsd,
  })) }],
  ...(['seedream-5-5', 'seedream-5-0-flash'] as const).map(id => [id, { rates:
    (['1K', '1.5K', '2K'] as const).map((value, index) => ({ value, label: value,
      rate: quoteNewSeedreamListCost({ model: id === 'seedream-5-5' ? '5.5' : 'flash', inputImages: 0,
        outputPixels: [[1_048_576, 2_359_296, 4_194_304][index]!] }).totalUsd })) }] as const),
  ['gpt-image-2-5-flare', { rates: GPT_IMAGE_25_ESTIMATOR_RATES }],
  ['gpt-image-2-5-sunburst', { rates: GPT_IMAGE_25_ESTIMATOR_RATES }],
  [
    'nano-banana',
    {
      rates: [
        {
          value: 'per-image',
          label: 'Per image',
          rate: 0.05,
        },
      ],
    },
  ],
  [
    'nano-banana-pro',
    {
      rates: [
        { value: '1k', label: '1K', rate: 0.15 },
        { value: '2k', label: '2K', rate: 0.15 },
        { value: '4k', label: '4K', rate: 0.3 },
      ],
    },
  ],
  [
    'nano-banana-2',
    {
      rates: [
        { value: '0.5k', label: '0.5K', rate: 0.04 },
        { value: '1k', label: '1K', rate: 0.08 },
        { value: '2k', label: '2K', rate: 0.12 },
        { value: '4k', label: '4K', rate: 0.16 },
      ],
    },
  ],
  [
    'gpt-image-2',
    {
      rates: [
        { value: '1024x768-low', label: '1024 x 768 · Low', rate: 0.01 },
        { value: '1024x768-medium', label: '1024 x 768 · Medium', rate: 0.04 },
        { value: '1024x768-high', label: '1024 x 768 · High', rate: 0.15 },
        { value: '1024x1024-low', label: '1024 x 1024 · Low', rate: 0.01 },
        { value: '1024x1024-medium', label: '1024 x 1024 · Medium', rate: 0.06 },
        { value: '1024x1024-high', label: '1024 x 1024 · High', rate: 0.22 },
        { value: '1024x1536-low', label: '1024 x 1536 · Low', rate: 0.01 },
        { value: '1024x1536-medium', label: '1024 x 1536 · Medium', rate: 0.05 },
        { value: '1024x1536-high', label: '1024 x 1536 · High', rate: 0.17 },
        { value: '1920x1080-low', label: '1920 x 1080 · Low', rate: 0.01 },
        { value: '1920x1080-medium', label: '1920 x 1080 · Medium', rate: 0.04 },
        { value: '1920x1080-high', label: '1920 x 1080 · High', rate: 0.16 },
        { value: '2560x1440-low', label: '2560 x 1440 · Low', rate: 0.01 },
        { value: '2560x1440-medium', label: '2560 x 1440 · Medium', rate: 0.06 },
        { value: '2560x1440-high', label: '2560 x 1440 · High', rate: 0.23 },
        { value: '3840x2160-low', label: '3840 x 2160 · Low', rate: 0.02 },
        { value: '3840x2160-medium', label: '3840 x 2160 · Medium', rate: 0.11 },
        { value: '3840x2160-high', label: '3840 x 2160 · High', rate: 0.41 },
      ],
    },
  ],
]);

export const PER_IMAGE_ENGINE_IDS = new Set<string>(Array.from(PER_IMAGE_ENGINE_CONFIG.keys()));

function centsToDollars(cents?: number | null) {
  if (typeof cents !== 'number' || Number.isNaN(cents)) return null;
  return cents / 100;
}

function quoteCanonicalUnitRate(params: {
  engineId: string;
  resolution: string;
  providerRate: number;
  currency: string;
  unit: 'image' | 'sec';
  pricingRules?: PricingRuleLite[];
}) {
  // These models get their prices from the current quote API.
  if (params.engineId === 'kling-v4-5-preview' || isSeedance26EngineId(params.engineId)
    || params.engineId === 'seedance-2-5-flash' || params.engineId === MAGI_2_ID || isHappyWanEngineId(params.engineId)) return null;
  if (params.engineId === NANO21_ENGINE_ID || isNewSeedreamEngineId(params.engineId)) {
    // These option hints do not replace the estimator's effective API quote.
    // Never derive Nano's fixed customer amount from a partial supplier cost.
    const cell = customerTariffs.cells.find(row => row.selector.engineId === params.engineId
      && row.selector.mode === 't2i' && row.selector.resolution === params.resolution.toUpperCase());
    if (!cell || cell.price.kind !== 'fixed') throw new Error('Missing fixed image tariff.');
    return cell.price.customerCents / 100;
  }
  const facts = buildPublicUnitPricingFacts({
    engineId: params.engineId,
    currency: params.currency,
    unitPriceCents: params.providerRate * 100,
    unit: params.unit,
  });
  return (
    quotePublicPricing({
      facts: facts.facts,
      scenario: {
        id: `estimator-rate:${params.engineId}:${params.resolution}`,
        engineId: params.engineId,
        resolution: params.resolution,
        membershipTier: 'member',
      },
      compatibilityProfileId: facts.compatibilityProfileId,
      pricingRules: params.pricingRules,
    }).customerTotalCents / 100
  );
}

function resolveAudioAddonKey(
  definition: ReturnType<PricingKernel['getDefinition']> | null,
  engineCaps: EngineCaps
): string | null {
  const addons = definition?.addons ?? engineCaps.pricingDetails?.addons ?? engineCaps.pricing?.addons ?? null;
  if (!addons) return null;
  if ('audio_off' in addons) return 'audio_off';
  if ('audio' in addons) return 'audio';
  return null;
}

export function buildAudioAddonPayload(
  addonKey: string | null | undefined,
  audioEnabled: boolean
): Record<string, boolean> | undefined {
  if (!addonKey) return undefined;
  if (addonKey === 'audio_off') {
    return audioEnabled ? undefined : { audio_off: true };
  }
  if (addonKey === 'audio') {
    return audioEnabled ? { audio: true } : undefined;
  }
  return undefined;
}

function getDurationField(engine: EngineCaps): EngineInputField | undefined {
  const optional = engine.inputSchema?.optional ?? [];
  return optional.find(
    (field) =>
      (field.id === 'duration_seconds' || field.id === 'duration') &&
      (!Array.isArray(field.modes) || !field.modes.length || field.modes.some((mode) => SUPPORTED_MODES.has(mode)))
  );
}

function parseDurationValue(raw: number | string | null | undefined) {
  if (raw == null) return null;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    const seconds = Math.round(raw);
    return { value: seconds, label: `${seconds}s` };
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const numeric = Number(trimmed.replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(numeric) || numeric <= 0) return null;
    const seconds = Math.round(numeric);
    const hasUnit = /[a-z]/i.test(trimmed);
    return { value: seconds, label: hasUnit ? trimmed : `${seconds}s` };
  }
  return null;
}

function collectDurationOptions(
  entry: FalEngineEntry,
  engineCaps: EngineCaps,
  durationField: EngineInputField | undefined,
  definition: ReturnType<PricingKernel['getDefinition']> | null
) {
  const map = new Map<number, string>();
  const add = (raw: number | string | null | undefined) => {
    const parsed = parseDurationValue(raw);
    if (!parsed) return;
    if (!map.has(parsed.value)) {
      map.set(parsed.value, parsed.label);
    }
  };

  entry.modes
    .filter((mode) => SUPPORTED_MODES.has(mode.mode))
    .forEach((mode) => {
      const durationCaps = mode.ui?.duration as
        | { options?: Array<number | string>; default?: number | string; min?: number | string; max?: number | string }
        | undefined;
      if (!durationCaps) return;
      if (Array.isArray(durationCaps.options)) {
        durationCaps.options.forEach((value) => add(value));
      }
      add(durationCaps.default);
      add(durationCaps.min);
      add(durationCaps.max);
    });

  if (Array.isArray(durationField?.values)) {
    durationField?.values.forEach((value) => add(value));
  }
  if (typeof durationField?.default === 'string' || typeof durationField?.default === 'number') {
    add(durationField.default);
  }

  const durationSteps = definition?.durationSteps;
  if (durationSteps) {
    const { options: stepOptions, default: stepDefault, min: stepMin, max: stepMax } = durationSteps as {
      options?: Array<number | string>;
      default?: number | string;
      min?: number | string;
      max?: number | string;
    };
    if (Array.isArray(stepOptions)) {
      stepOptions.forEach((value) => add(value));
    }
    add(stepDefault);
    add(stepMin);
    add(stepMax);
  }

  if (!map.size && engineCaps.maxDurationSec) {
    add(engineCaps.maxDurationSec);
  }

  return Array.from(map.entries())
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.value - b.value);
}

export function buildEngineOption(
  entry: FalEngineEntry,
  engineCaps: EngineCaps,
  pricingEngineCaps: EngineCaps,
  kernel: PricingKernel,
  descriptions: Record<string, string>,
  overrides?: EngineOptionOverrides,
  pricingRules?: PricingRuleLite[]
): EngineOption | null {
  if (entry.availability === 'paused') {
    return null;
  }

  const pricingEngineId = overrides?.pricingEngineId ?? entry.id;
  const definition = buildPricingDefinition(pricingEngineCaps) ?? kernel.getDefinition(pricingEngineId);
  const optionId = overrides?.idOverride ?? entry.id;
  const labelOverride = overrides?.labelOverride;
  const perSecond = pricingEngineCaps.pricingDetails?.perSecondCents ?? engineCaps.pricingDetails?.perSecondCents;
  const perSecondDefault = centsToDollars(perSecond?.default);
  const currency = definition?.currency ?? pricingEngineCaps.pricingDetails?.currency ?? 'USD';
  const resolutionSources = engineCaps.resolutions?.length
    ? engineCaps.resolutions
    : definition
      ? Object.keys(definition.resolutionMultipliers)
      : [];

  const perImageConfig = PER_IMAGE_ENGINE_CONFIG.get(entry.id);

  let rates: EngineOption['resolutions'];

  if (perImageConfig) {
    rates = perImageConfig.rates.map((entryRate) => ({
      ...entryRate,
      providerRate: entryRate.rate,
      rate: quoteCanonicalUnitRate({
        engineId: pricingEngineId,
        resolution: entryRate.value,
        providerRate: entryRate.rate,
        currency,
        unit: 'image',
        pricingRules,
      }),
    }));
  } else {
    rates = resolutionSources
      .map((resolution) => {
        const displayResolution = formatResolutionLabel(entry.id, resolution);
        let providerRate: number | null = null;
        if (definition) {
          const multiplier =
            definition.resolutionMultipliers[resolution] ?? definition.resolutionMultipliers.default ?? 1;
          providerRate = (definition.baseUnitPriceCents * multiplier) / 100;
        } else {
          const cents = perSecond?.byResolution?.[resolution] ?? perSecond?.default;
          providerRate = centsToDollars(cents) ?? perSecondDefault;
        }
        if (!providerRate) return null;
        return {
          value: resolution,
          label: displayResolution.toUpperCase(),
          providerRate,
          rate: quoteCanonicalUnitRate({
            engineId: pricingEngineId,
            resolution,
            providerRate,
            currency,
            unit: 'sec',
            pricingRules,
          }),
        };
      })
      .filter((rate): rate is EngineOption['resolutions'][number] => Boolean(rate));

    if (!rates.length && definition) {
      const providerRate = definition.baseUnitPriceCents / 100;
      rates = [
        {
          value: 'default',
          label: 'DEFAULT',
          providerRate,
          rate: quoteCanonicalUnitRate({
            engineId: pricingEngineId,
            resolution: 'default',
            providerRate,
            currency,
            unit: 'sec',
            pricingRules,
          }),
        },
      ];
    }

    if (!rates.length) {
      return null;
    }
  }

  const durationField = getDurationField(engineCaps);
  const defaultMin = typeof durationField?.min === 'number' ? durationField.min : engineCaps.maxDurationSec || 4;
  const defaultMax = typeof durationField?.max === 'number' ? durationField.max : engineCaps.maxDurationSec || defaultMin;
  const fallbackMin = Math.max(definition?.durationSteps?.min ?? defaultMin ?? 4, MIN_DURATION_SEC);
  let fallbackMax = definition?.durationSteps?.max ?? defaultMax ?? fallbackMin;
  if (fallbackMax < fallbackMin) {
    fallbackMax = fallbackMin;
  }

  const rawDurationOptions = collectDurationOptions(entry, engineCaps, durationField, definition).filter(
    (option) => option.value >= fallbackMin && option.value <= fallbackMax
  );
  const minDuration = rawDurationOptions.length ? rawDurationOptions[0].value : fallbackMin;
  const maxDuration = rawDurationOptions.length ? rawDurationOptions[rawDurationOptions.length - 1].value : fallbackMax;
  const durationOptions = rawDurationOptions;

  const defaultDurationRaw =
    parseDurationValue(definition?.durationSteps?.default as number | string | undefined)?.value ??
    parseDurationValue(
      typeof durationField?.default === 'string' || typeof durationField?.default === 'number'
        ? durationField.default
        : undefined
    )?.value ??
    durationOptions[Math.floor(durationOptions.length / 2)]?.value ??
    Math.round((minDuration + maxDuration) / 2);
  const defaultDuration = Math.min(Math.max(defaultDurationRaw ?? minDuration, minDuration), maxDuration);

  const brand = getPartnerByEngineId(entry.id);
  const availabilityLink =
    entry.availability !== 'available' ? brand?.availabilityLink ?? engineCaps.apiAvailability ?? null : null;
  const description =
    overrides?.descriptionOverride ??
    descriptions[optionId] ??
    descriptions[entry.id] ??
    entry.seo.description ??
    entry.marketingName;
  const sortIndex = overrides?.sortIndexOverride ?? FAL_ENGINE_ORDER.get(entry.id) ?? Number.MAX_SAFE_INTEGER;
  const audioAddonKey = resolveAudioAddonKey(definition, engineCaps);
  const audioToggle = Boolean(audioAddonKey);

  return {
    id: optionId,
    label: labelOverride ?? entry.marketingName,
    description,
    minDuration,
    maxDuration,
    durationOptions,
    defaultDuration,
    resolutions: rates,
    currency,
    availability: entry.availability,
    availabilityLink,
    showResolution: !perImageConfig,
    rateUnit: perImageConfig ? '/image' : '/s',
    audioIncluded: Boolean(engineCaps.audio) && !audioToggle,
    audioToggle,
    audioAddonKey,
    pricingEngineId,
    pricingEngineCaps,
    sortIndex,
    baseEngineId: entry.id,
    showDuration: overrides?.showDuration ?? !perImageConfig,
  };
}

export function formatCurrency(value: number, currency: string) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(value);
}
