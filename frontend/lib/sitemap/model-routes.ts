import type { AppLocale } from '@/i18n/locales';
import { publicPageDate } from '@/lib/seo/public-dates';
import { latestEditorialDay } from '@/lib/seo/iso-date';
import { hasModelLocale } from './model-locales';
import { LOCALES, type CanonicalPathEntry } from './types';

export type ModelSitemapRosterEntry = {
  modelSlug?: string | null;
  surfaces?: {
    modelPage?: {
      indexable?: boolean;
      includeInSitemap?: boolean;
    };
  };
};

export type ModelRouteProjectionOptions = {
  getLastModified?: (slug: string, locale: AppLocale) => string | undefined;
  hasLocale?: (slug: string, locale: AppLocale) => boolean;
};

export function isModelRosterEntryInSitemap(model: ModelSitemapRosterEntry): boolean {
  return Boolean(
    model.modelSlug &&
      model.surfaces?.modelPage?.indexable === true &&
      model.surfaces.modelPage.includeInSitemap === true,
  );
}

export function buildModelRouteEntriesFromRoster(
  roster: readonly ModelSitemapRosterEntry[],
  options: ModelRouteProjectionOptions = {},
): CanonicalPathEntry[] {
  const localeExists = options.hasLocale ?? hasModelLocale;

  return roster.filter(isModelRosterEntryInSitemap).map((model) => {
    const slug = model.modelSlug as string;
    const englishPath = `/models/${slug}`;
    const locales = LOCALES.filter((locale) => locale === 'en' || localeExists(slug, locale));
    const lastModifiedByLocale = Object.fromEntries(locales.map((locale) => [
      locale,
      options.getLastModified ? options.getLastModified(slug, locale) : publicPageDate(englishPath, locale),
    ]));
    return {
      englishPath, locales, lastModifiedByLocale,
      lastModified: latestEditorialDay(...Object.values(lastModifiedByLocale)),
    };
  });
}
