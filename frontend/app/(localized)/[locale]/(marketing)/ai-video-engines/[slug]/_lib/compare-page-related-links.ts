import { modelCover } from '@/components/marketing/model-cover';
import type { AppLocale } from '@/i18n/locales';
import { isPublishedComparisonSlug } from '@/lib/compare-hub/data';
import { isComparisonIndexable } from '@/lib/compare-hub/indexation';
import { RELATED_COMPARISONS } from './compare-page-config';
import { formatEngineName, getCanonicalCompareSlug, resolveEngines } from './compare-page-helpers';

export type RelatedComparisonLink = {
  href: { pathname: string; params: { slug: string } };
  label: string;
  models: { id: string; label: string; brandId: string; cover: string | undefined }[];
};

export function buildRelatedComparisonLinks(canonicalSlug: string, locale: AppLocale): RelatedComparisonLink[] {
  const relatedSlugs = RELATED_COMPARISONS[canonicalSlug] ?? [];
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
