import catalog from '@/config/engine-catalog.json';
import { getRuntimeModelByCanonicalSlug } from '@/config/model-runtime';
import type { AppLocale } from '@/i18n/locales';
import { getPublishedComparisonSlugs } from '@/lib/compare-hub/data';
import { isComparisonIndexable } from '@/lib/compare-hub/indexation';

const names = new Map(catalog.map(entry => [entry.modelSlug, entry.marketingName]));

// Archive links are part of the historical model page. They never enter the
// live generation catalog, model selector or active comparison suggestions.
export function getModelComparisonArchive(slug: string, locale: AppLocale) {
  const model = getRuntimeModelByCanonicalSlug(slug);
  if (model?.lifecycle !== 'deep_legacy' || !model.publication.model.published || model.presentationOnly) return null;
  const name = names.get(model.slug);
  if (!name) return null;

  const links = getPublishedComparisonSlugs().flatMap(pair => {
    const [left, right] = pair.split('-vs-');
    if ((left !== slug && right !== slug) || !isComparisonIndexable(locale, pair)) return [];
    const other = getRuntimeModelByCanonicalSlug(left === slug ? right : left);
    if (!other || other.presentationOnly || other.lifecycle === 'retired') return [];
    const opponent = names.get(other.slug);
    return opponent ? [{ slug: pair, opponent }] : [];
  });
  links.sort((a, b) => a.opponent.localeCompare(b.opponent, locale, { numeric: true }));
  return links.length ? { name, links } : null;
}
