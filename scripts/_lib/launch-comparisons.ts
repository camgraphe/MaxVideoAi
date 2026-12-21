import { isRuntimeModelPublicCurrent, type RuntimeModelEntry } from '../../frontend/config/model-runtime.ts';
import { buildCanonicalCompareSlug } from '../../frontend/lib/compare-hub/pairs';
import { getIndexableComparisonLocales } from '../../frontend/lib/compare-hub/indexation';

type Source = {
  models: readonly RuntimeModelEntry[];
  published: ReadonlySet<string>;
  featured: readonly string[];
  registered: Record<string, readonly { promptHash: string; videoIds: readonly string[] }[]>;
};

export function describeLaunchPair(slug: string, source: Source) {
  const published = source.published.has(slug);
  return {
    slug,
    published,
    locales: published ? getIndexableComparisonLocales(slug) : [],
    registered: source.registered[slug]?.length ?? 0,
  };
}

export function isLaunchVideo(model: RuntimeModelEntry) {
  return model.category === 'video' && model.lifecycle === 'current' && !model.presentationOnly;
}

/** One editorial review per intent. An unpublished suggestion never opens a public route. */
export function planLaunchComparisons(model: RuntimeModelEntry, source: Source) {
  if (!isLaunchVideo(model)) throw new Error('Expected a current video model: ' + model.slug);
  const suggestions = model.publication.compare.suggestedOpponentIds;
  const candidates = source.models.flatMap(other => {
    if (model.id === other.id || model.slug === other.slug || !isLaunchVideo(other) ||
      !isRuntimeModelPublicCurrent(other) || !other.publication.compare.published || !other.publication.compare.indexed) return [];
    const slug = buildCanonicalCompareSlug(model.slug, other.slug);
    const suggested = suggestions.indexOf(other.id);
    const featured = source.featured.indexOf(slug);
    const sameFamily = Boolean(model.family && model.family === other.family);
    // A first family can have no sibling. Never invent a competitor from alphabetical catalogue order.
    if (!sameFamily && suggested < 0 && !source.published.has(slug) &&
        !model.publication.compare.publishedPairIds.includes(other.id) &&
        !other.publication.compare.publishedPairIds.includes(model.id)) return [];
    return [{
      pair: describeLaunchPair(slug, source),
      sameFamily,
      suggested: suggested < 0 ? Infinity : suggested,
      featured: featured < 0 ? Infinity : featured,
      familyRank: other.publication.examples.familyRank ?? Infinity,
    }];
  }).sort((a, b) => Number(b.pair.published) - Number(a.pair.published) ||
    a.suggested - b.suggested || a.featured - b.featured || a.familyRank - b.familyRank ||
    a.pair.slug.localeCompare(b.pair.slug, 'en'));

  return {
    model: model.slug,
    version: candidates.find(item => item.sameFamily)?.pair ?? null,
    competitor: candidates.find(item => !item.sameFamily)?.pair ?? null,
  };
}

export function checkRegisteredSelections(source: Source) {
  for (const [slug, entries] of Object.entries(source.registered)) {
    const seen = new Set<string>();
    for (const { promptHash, videoIds } of entries) {
      if (!/^[a-f0-9]{64}$/.test(promptHash) || seen.has(promptHash) ||
        videoIds.length !== 2 || videoIds[0] === videoIds[1] || !videoIds.every(id => id.trim())) {
        throw new Error('Invalid or duplicate same-prompt selection for ' + slug);
      }
      seen.add(promptHash);
    }
  }
}
