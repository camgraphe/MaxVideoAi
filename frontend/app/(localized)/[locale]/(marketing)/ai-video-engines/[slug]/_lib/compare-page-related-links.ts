import { modelCover } from '@/components/marketing/model-cover';
import type { AppLocale } from '@/i18n/locales';
import { getRuntimeModelByCanonicalSlug } from '@/config/model-runtime';
import { getPopularComparisons, getPublishedComparisonSlugs, getSuggestedOpponentSlugs, isPublishedComparisonSlug } from '@/lib/compare-hub/data';
import { isComparisonIndexable } from '@/lib/compare-hub/indexation';
import { RELATED_COMPARISONS } from './compare-page-config';
import { formatEngineName, getCanonicalCompareSlug, resolveEngines } from './compare-page-helpers';

export type RelatedComparisonLink = {
  href: { pathname: string; params: { slug: string } };
  label: string;
  models: { id: string; label: string; brandId: string; cover: string | undefined }[];
};

// Build the adjacency list once. Only editorially approved pairs may
// appear here, even when the interactive picker supports other permutations.
const neighbors = new Map<string, Map<string, string>>();
for (const slug of getPublishedComparisonSlugs()) {
  const [a, b] = slug.split('-vs-');
  for (const [model, opponent] of [[a, b], [b, a]]) {
    const pairs = neighbors.get(model) ?? new Map<string, string>();
    pairs.set(opponent, slug);
    neighbors.set(model, pairs);
  }
}
const featured = new Map(getPopularComparisons().map(({ slug }, position) => [slug, position]));

function adjacentPairs(slug: string, locale: AppLocale) {
  const [a, b] = slug.split('-vs-');
  const alternatives = (model: string, other: string) => {
    const family = getRuntimeModelByCanonicalSlug(other)?.family;
    const suggested = getSuggestedOpponentSlugs(model, 5);
    return Array.from(neighbors.get(model) ?? [])
      .filter(([, pair]) => pair !== slug && isComparisonIndexable(locale, pair))
      .map(([opponent, pair]) => {
        const candidate = getRuntimeModelByCanonicalSlug(opponent);
        const rank = suggested.indexOf(opponent);
        return {
          pair, current: candidate?.lifecycle === 'current', sibling: candidate?.family === family,
          priority: rank >= 0 ? rank : suggested.length + (featured.get(pair) ?? featured.size),
        };
      })
      .sort((x, y) => Number(y.current) - Number(x.current) || Number(y.sibling) - Number(x.sibling) || x.priority - y.priority)
      .map(({ pair }) => pair);
  };
  const left = alternatives(a, b);
  const right = alternatives(b, a);
  return [left[0], right[0], ...left.slice(1), ...right.slice(1)].filter(Boolean).slice(0, 3);
}

export function buildRelatedComparisonLinks(canonicalSlug: string, locale: AppLocale): RelatedComparisonLink[] {
  const curated = (RELATED_COMPARISONS[canonicalSlug] ?? []).filter(pair => isComparisonIndexable(locale, pair));
  const relatedSlugs = curated.length ? curated : adjacentPairs(canonicalSlug, locale);
  return relatedSlugs
    .map((pairSlug) => {
      const resolvedPair = resolveEngines(pairSlug);
      if (!resolvedPair) return null;
      const canonicalPair = getCanonicalCompareSlug(pairSlug)?.canonicalSlug ?? pairSlug;
      if (!isPublishedComparisonSlug(canonicalPair)) return null;
      if (!isComparisonIndexable(locale, canonicalPair)) return null;
      return {
        href: { pathname: '/ai-video-engines/[slug]', params: { slug: canonicalPair } },
        models: [resolvedPair.left, resolvedPair.right].map(entry => ({
          cover: modelCover(entry.modelSlug), id: entry.engineId, brandId: entry.brandId, label: formatEngineName(entry),
        })),
        label: `${formatEngineName(resolvedPair.left)} vs ${formatEngineName(resolvedPair.right)}`,
      };
    })
    .filter((item): item is RelatedComparisonLink => Boolean(item));
}
