import type { AppLocale } from '@/i18n/locales';
import type { PublicModelQuote } from '@/lib/pricing-public-model-contract';
import { formatCurrencyForLocale } from '../../../pricing/_lib/pricingPageContent';
import type { ModelDecisionScenarioDetails } from './model-decision-scenario-details';
import type { ModelDecisionData } from './model-page-decision-data';
import type { ModelDecisionPricingScenario } from './model-page-decision-pricing';

export type PricedTake = {
  quote: Extract<PublicModelQuote, { status: 'exact' }>;
  details: ModelDecisionScenarioDetails;
};

/** Add independently quoted videos for an example budget. Never derive a rate or a new offer. */
export function compareTakeBudgets(
  locale: AppLocale,
  copy: NonNullable<ModelDecisionData['pricing']['takeComparison']>,
  draft?: PricedTake,
  full?: PricedTake,
): ModelDecisionPricingScenario[] {
  if (!draft || !full || draft.quote.currency !== full.quote.currency) return [];
  const a = draft.details;
  const b = full.details;
  if (a.resolution !== '480p' || b.resolution !== '1080p' || a.seconds !== b.seconds ||
    a.mode !== b.mode || a.aspectRatio !== b.aspectRatio || a.audio !== b.audio ||
    a.referenceImages !== b.referenceImages || a.referenceVideoSeconds !== b.referenceVideoSeconds) return [];
  const preview = draft.quote.amountCents;
  const final = full.quote.amountCents;
  if (![preview, final, 3 * preview + final, 3 * final].every(cents => Number.isSafeInteger(cents) && cents >= 0)) return [];
  const format = (cents: number) => formatCurrencyForLocale(locale, full.quote.currency, cents / 100);
  const selectedTotal = 3 * preview + final;
  const directTotal = 3 * final;
  const selectedNote = copy.savingsNote && selectedTotal < directTotal
    ? copy.savingsNote.replace('{savings}', () => format(directTotal - selectedTotal))
    : copy.selected.note;
  return [
    { id: 'one-draft-one-final', ...copy.single, value: format(preview + final) },
    { id: 'three-drafts-one-final', ...copy.selected, note: selectedNote, value: format(selectedTotal) },
    { id: 'three-direct', ...copy.direct, value: format(directTotal) },
  ];
}
