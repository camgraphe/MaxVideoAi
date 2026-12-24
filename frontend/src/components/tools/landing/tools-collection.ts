import type { AppLocale } from '@/i18n/locales';
import { localizePathFromEnglish } from '@/lib/i18n/paths';
import { publicPageDate } from '@/lib/seo/public-dates';
import { toolDirectory, type DirectoryItem } from '../tool-directory';

export function guideHref(locale: AppLocale, tool: DirectoryItem) {
  if (!tool.guide) return tool.href;
  const [page, anchor] = tool.guide.split('#');
  return localizePathFromEnglish(locale, page) + (anchor ? '#' + anchor : '');
}

/** Project only the ordered cards that are actually available on the public hub. */
export function buildToolsCollection(locale: AppLocale, name: string, description: string) {
  const origin = 'https://maxvideoai.com';
  const url = origin + localizePathFromEnglish(locale, '/tools');
  const items = toolDirectory(locale).filter(tool => tool.guide);
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name, description, url, inLanguage: locale,
    dateModified: publicPageDate('/tools', locale),
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: items.length,
      itemListElement: items.map((item, index) => ({
        '@type': 'ListItem', position: index + 1, name: item.title, url: origin + guideHref(locale, item),
      })),
    },
  };
}
