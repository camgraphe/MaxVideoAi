import { buildSiteOrganizationReference } from '@/lib/seo/site-organization-schema';
import type { ComparePageOverride } from './compare-page-overrides-types';
import type { comparisonEvidenceSchema } from './compare-references';
import type { ComparePageCopy } from './compare-page-copy';
import { formatEngineName, formatTemplate, replaceCriteriaCount } from './compare-page-helpers';
import { getComparisonCriteriaCount } from './compare-page-scorecard';
import type { EngineCatalogEntry } from './compare-page-types';

type CompareMetaOverride = {
  title?: string;
  description?: string;
};

export function buildCompareBreadcrumbJsonLd({
  compareCopy,
  compareHubCanonicalUrl,
  comparisonCanonicalUrl,
  left,
  right,
}: {
  compareCopy: ComparePageCopy;
  compareHubCanonicalUrl: string;
  comparisonCanonicalUrl: string;
  left: EngineCatalogEntry;
  right: EngineCatalogEntry;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: compareCopy.breadcrumb?.root ?? 'Comparisons',
        item: compareHubCanonicalUrl,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: `${formatEngineName(left)} vs ${formatEngineName(right)}`,
        item: comparisonCanonicalUrl,
      },
    ],
  };
}

// A table assembled from specifications alone is a WebPage. Only a
// substantive, published editorial recommendation is also an Article.
export function hasComparisonArticle(copy?: ComparePageOverride | null) {
  return Boolean(copy?.decisionSummary || copy?.quickVerdict?.body);
}

export function buildCompareWebPageJsonLd({
  evidence,
  dateModified,
  authored,
  compareHubCanonicalUrl,
  compareCopy,
  comparisonCanonicalUrl,
  pairHasNativeAudio,
  left,
  metaOverride,
  right,
}: {
  compareCopy: ComparePageCopy;
  comparisonCanonicalUrl: string;
  pairHasNativeAudio: boolean;
  left: EngineCatalogEntry;
  compareHubCanonicalUrl?: string;
  evidence?: ReturnType<typeof comparisonEvidenceSchema>;
  dateModified?: string;
  authored?: ComparePageOverride | null;
  metaOverride?: CompareMetaOverride | null;
  right: EngineCatalogEntry;
}) {
  const criteriaCount = getComparisonCriteriaCount(pairHasNativeAudio);
  const descriptionTemplate = replaceCriteriaCount(
    metaOverride?.description ?? compareCopy.meta?.description ??
      `Compare {left} vs {right} with pricing, key specs, and a scorecard across ${criteriaCount} criteria on MaxVideoAI.`,
    criteriaCount
  );

  const author = buildSiteOrganizationReference();
  const page = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    dateModified,
    author,
    ...evidence,
    ...(compareHubCanonicalUrl ? { isPartOf: { '@type': 'CollectionPage', '@id': compareHubCanonicalUrl } } : {}),
    name: formatTemplate(
      metaOverride?.title ?? compareCopy.meta?.title ?? '{left} vs {right}: specs, pricing & quality',
      { left: formatEngineName(left), right: formatEngineName(right) }
    ),
    url: comparisonCanonicalUrl,
    description: formatTemplate(descriptionTemplate, {
      left: formatEngineName(left),
      right: formatEngineName(right),
    }),
  };

  if (!dateModified || !hasComparisonArticle(authored)) return page;
  return {
    ...page,
    mainEntity: {
      '@type': 'Article',
      '@id': `${comparisonCanonicalUrl}#article`,
      mainEntityOfPage: comparisonCanonicalUrl,
      headline: page.name,
      description: page.description,
      inLanguage: page.inLanguage,
      dateModified,
      author,
      publisher: author,
    },
  };
}
