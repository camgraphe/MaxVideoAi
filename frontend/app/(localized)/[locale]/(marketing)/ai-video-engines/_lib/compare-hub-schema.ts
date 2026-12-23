import { publicPageDate } from '@/lib/seo/public-dates';
import type { AppLocale } from '@/i18n/locales';
import type { HubPair } from '@/lib/compare-hub/data';
import { buildMetadataUrls } from '@/lib/metadataUrls';
import type { HubCopy } from './ai-video-engines-copy';

export function buildHubCollection(locale: AppLocale, copy: HubCopy, picks: HubPair[]) {
  const url = buildMetadataUrls(locale, undefined, { englishPath: '/ai-video-engines' }).canonical;
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    dateModified: publicPageDate('/ai-video-engines', locale),
    '@id': url,
    url,
    inLanguage: locale,
    name: copy.hero.title,
    description: copy.hero.intro,
    mainEntity: {
      '@type': 'ItemList',
      name: copy.sections.popularTitle,
      numberOfItems: picks.length,
      itemListElement: picks.map((pair, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: pair.label,
        url: buildMetadataUrls(locale, undefined, { englishPath: `/ai-video-engines/${pair.slug}` }).canonical,
      })),
    },
  };
}
