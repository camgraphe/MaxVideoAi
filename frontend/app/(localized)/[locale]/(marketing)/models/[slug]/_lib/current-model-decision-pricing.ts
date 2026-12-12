import type { FalEngineEntry } from '@/config/falEngines';
import type { AppLocale } from '@/i18n/locales';
import type { PublicModelQuote, PublicModelQuoteInput } from '@/lib/pricing-public-model-contract';
import { quotePublicModelScenario, resolvePublicModelScenario } from '@/server/pricing/quote-public-model-scenario';

import { formatCurrencyForLocale } from '../../../pricing/_lib/pricingPageContent';
import { getPricingHubCopy } from '../../../pricing/_lib/pricingHubCopy';
import type { ModelDecisionPricingScenario } from './model-page-decision-pricing';
import { buildModelDecisionData } from './model-page-decision-data';
import { getModelPageTemplateConfig } from './model-page-template-registry';
import type { ModelPagePricingPreset } from './model-page-template-types';
import { formatModelDecisionScenarioDetails, modelDecisionScenarioCopy, modelDecisionScenarioDetails } from './model-decision-scenario-details';

function scenarioInput(entry: FalEngineEntry, preset: ModelPagePricingPreset): PublicModelQuoteInput | null {
  if (typeof preset.fixedValueKey === 'string') return null;
  if (typeof preset.imageResolution === 'string') {
    if ((preset.quantity ?? 1) !== 1) return null;
    return { modelId: entry.id, mode: preset.mode ?? 't2i', durationSec: 1,
      resolution: preset.imageResolution, quantity: 1,
      ...(preset.imageQuality ? { quality: preset.imageQuality } : {}),
      ...(preset.referenceImageCount ? { referenceImageCount: preset.referenceImageCount } : {}) };
  }
  if (typeof preset.seconds === 'number' && typeof preset.resolution === 'string') {
    return { modelId: entry.id, mode: preset.mode ?? 't2v', durationSec: preset.seconds,
      resolution: preset.resolution,
      ...('aspectRatio' in preset && preset.aspectRatio ? { aspectRatio: preset.aspectRatio } : {}),
      ...(preset.audio !== undefined ? { audio: preset.audio } : {}),
      ...(preset.referenceImageCount ? { referenceImageCount: preset.referenceImageCount } : {}) };
  }
  return null;
}

function neutralImageNote(locale: AppLocale, quantity: number): string {
  return locale === 'fr' ? `${quantity} images` : locale === 'es' ? `${quantity} imágenes` : `${quantity} images`;
}

/** Only exact current quotes may populate numeric decision cards. */
export async function refreshModelDecisionPricingScenarios(
  entry: FalEngineEntry,
  locale: AppLocale,
  scenarios: ModelDecisionPricingScenario[],
  presets: ModelPagePricingPreset[],
  quote: (input: PublicModelQuoteInput) => Promise<PublicModelQuote> = quotePublicModelScenario,
  { showScenarioDetails = false }: { showScenarioDetails?: boolean } = {},
): Promise<ModelDecisionPricingScenario[]> {
  const byId = new Map(presets.map((preset) => [preset.id, preset]));
  return Promise.all(scenarios.map(async (scenario) => {
    const preset = byId.get(scenario.id);
    if (!preset || typeof preset.fixedValueKey === 'string') return scenario;
    const input = scenarioInput(entry, preset);
    const current = input ? await quote(input) : { status: 'unavailable' as const };
    const resolved = showScenarioDetails && input ? resolvePublicModelScenario(input) : null;
    const details = resolved ? modelDecisionScenarioDetails(resolved.context) : null;
    const note = /(?:\$\s*\d|\d[.,]\d{2}\s*\$)/.test(scenario.note) &&
      typeof preset.imageResolution === 'string'
      ? neutralImageNote(locale, preset.quantity ?? 1) : scenario.note;
    return { ...scenario,
      note: showScenarioDetails ? details ? formatModelDecisionScenarioDetails(details, locale)
        : modelDecisionScenarioCopy(locale).unavailable : note,
      ...(details ? { details, priceUnitLabel: current.status === 'exact'
        ? modelDecisionScenarioCopy(locale).perVideo : undefined } : {}),
      value: current.status === 'exact' && (!showScenarioDetails || details)
      ? formatCurrencyForLocale(locale, current.currency, current.amountCents / 100)
      : getPricingHubCopy(locale).liveQuote };
  }));
}

export async function buildCurrentModelDecisionData(
  entry: FalEngineEntry, locale: AppLocale, decisionContent: unknown,
  quote: (input: PublicModelQuoteInput) => Promise<PublicModelQuote> = quotePublicModelScenario,
) {
  const data = buildModelDecisionData({ engine: entry, locale, decisionContent });
  const config = data ? getModelPageTemplateConfig(entry.modelSlug) : null;
  return { config, data: data && config
    ? { ...data, pricing: { ...data.pricing,
      scenarios: await refreshModelDecisionPricingScenarios(entry, locale,
        data.pricing.scenarios, config.pricing.presets, quote,
        { showScenarioDetails: config.pricing.showScenarioDetails }) } }
    : data };
}
