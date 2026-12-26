import { selectionReviewDay } from './best-for-selection-review';
import { DETAIL_COPY, type ExamplePreviewPick } from './best-for-detail-config';
import { guide as reference } from './reference-guide';
import type { AppLocale } from '@/i18n/locales';
import { getLocalizedUrl } from '@/lib/metadataUrls';
import type {
  BestForEntry,
  RankedPick,
} from './best-for-detail-config';

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function buildBreadcrumbJsonLd(locale: AppLocale, entry: BestForEntry, title: string, canonicalUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Best for',
        item: getLocalizedUrl(locale, '/ai-video-engines/best-for'),
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: title || entry.title,
        item: canonicalUrl,
      },
    ],
  };
}

export function buildBestForItemListJsonLd(locale: AppLocale, picks: RankedPick[], canonicalUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `AI video model shortlist for ${canonicalUrl.split('/').pop()?.replace(/-/g, ' ') ?? 'this use case'}`,
    itemListOrder: 'https://schema.org/ItemListOrderAscending',
    itemListElement: picks.map((pick) => ({
      '@type': 'ListItem',
      position: pick.rank,
      name: pick.engine?.marketingName ?? pick.slug,
      description: pick.reason,
      url: getLocalizedUrl(locale, `/models/${pick.slug}`),
    })),
  };
}

export function buildBestForWebPageJsonLd(title: string, description: string, canonicalUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    dateModified: selectionReviewDay(canonicalUrl.split('/').pop() ?? ''),
    name: title,
    url: canonicalUrl,
    description,
  };
}

/** Connect only the reference guide's visible entities. Its linked watch pages
 * own the VideoObjects. The two inline clips are supporting illustrations. */
export function buildBestForDetailSchemas(
  locale: AppLocale, entry: BestForEntry, title: string, description: string,
  canonicalUrl: string, picks: RankedPick[], examples: ExamplePreviewPick[],
) {
  const breadcrumb = buildBreadcrumbJsonLd(locale, entry, title, canonicalUrl);
  const shortlist = buildBestForItemListJsonLd(locale, picks, canonicalUrl);
  const page = buildBestForWebPageJsonLd(title, description, canonicalUrl);
  if (entry.slug !== 'reference-to-video') return [breadcrumb, shortlist, page];

  const breadcrumbId = canonicalUrl + '#breadcrumb';
  const listId = canonicalUrl + '#compare-shortlist';
  const links = examples.flatMap(({ example }) => {
    const path = example?.watchPath;
    return path?.startsWith('/video/') ? [new URL(path, canonicalUrl).href] : [];
  });
  return [
    { ...breadcrumb, '@id': breadcrumbId, itemListElement: breadcrumb.itemListElement.map(item => ({
      ...item, name: item.position === 1 ? DETAIL_COPY[locale].eyebrow : reference.crumb[locale],
    })) },
    {
      ...shortlist, '@id': listId, name: reference.selection[locale],
      numberOfItems: shortlist.itemListElement.length,
    },
    {
      ...page, '@id': canonicalUrl + '#webpage', inLanguage: locale,
      breadcrumb: { '@id': breadcrumbId }, mainEntity: { '@id': listId },
      ...(links.length ? { relatedLink: links } : {}),
    },
  ];
}
