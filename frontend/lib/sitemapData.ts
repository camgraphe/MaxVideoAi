import { defaultLocale, type AppLocale } from '@/i18n/locales';
import modelRoster from '@/config/model-roster.json';
import { localizePathFromEnglish } from '@/lib/i18n/paths';
import { contributesToCollectionDate, publicPageDate } from '@/lib/seo/public-dates';
import { HREFLANG_VARIANTS } from '@/lib/seo/alternateLocales';
import { getCanonicalPathEntries } from './sitemap/route-discovery';
import {
  formatLastModified,
  getLatestEntryDate,
  getManualSitemapLastModified,
  getModelsSitemapLastModified,
  getSitemapFileName,
  getVideoSitemapLastModified,
} from './sitemap/lastmod';
import {
  buildModelRouteEntriesFromRoster,
  type ModelRouteProjectionOptions,
  type ModelSitemapRosterEntry,
} from './sitemap/model-routes';
import { LOCALES, LOCALE_SITEMAP_PATHS, type SitemapEntry } from './sitemap/types';
import { buildAbsoluteUrl, escapeXml } from './sitemap/xml';

export type { SitemapEntry };
export { escapeXml, LOCALES, LOCALE_SITEMAP_PATHS };

export async function getLocaleSitemapEntries(locale: AppLocale): Promise<SitemapEntry[]> {
  return projectLocaleEntries(locale, await getCanonicalPathEntries());
}

function projectLocaleEntries(locale: AppLocale, canonicalEntries: Awaited<ReturnType<typeof getCanonicalPathEntries>>) {
  const seen = new Set<string>();
  const entries: SitemapEntry[] = [];

  const addLocalizedPath = (
    englishPath: string,
    lastModified?: string,
    availableLocales?: AppLocale[],
    disableAlternates?: boolean
  ) => {
    if (availableLocales && !availableLocales.includes(locale)) {
      return;
    }
    const localizedPath = localizePathFromEnglish(locale, englishPath);
    const url = buildAbsoluteUrl(localizedPath);
    if (seen.has(url)) {
      return;
    }
    seen.add(url);
    entries.push({
      url,
      lastModified: publicPageDate(englishPath, locale, lastModified),
      englishPath,
      locales: availableLocales,
      disableAlternates,
    });
  };

  canonicalEntries.forEach((entry) => {
    addLocalizedPath(
      entry.englishPath, entry.lastModifiedByLocale?.[locale] ?? entry.lastModified, entry.locales, entry.disableAlternates
    );
  });

  // These collections reflect their own published translations, never the
  // maximum timestamp from a different language or an unpublished entry.
  for (const root of ['/docs', '/blog', '/examples', '/ai-video-engines']) {
    const hub = entries.find((entry) => entry.englishPath === root);
    if (hub) hub.lastModified = getLatestEntryDate(entries.filter((entry) =>
      entry === hub || contributesToCollectionDate(root, entry.englishPath)
    ));
  }
  return entries;
}

export async function buildLocaleSitemapXml(locale: AppLocale): Promise<string> {
  const entries = await getLocaleSitemapEntries(locale);
  const body = entries
    .map((entry) => {
      const lines = [`  <url>`, `    <loc>${escapeXml(entry.url)}</loc>`];
      if (entry.lastModified) {
        lines.push(`    <lastmod>${escapeXml(entry.lastModified)}</lastmod>`);
      }
      if (!entry.disableAlternates) {
        const availableLocales = entry.locales?.length ? entry.locales : LOCALES;
        const hrefByLocale = new Map(
          availableLocales.map((availableLocale) => [
            availableLocale,
            buildAbsoluteUrl(localizePathFromEnglish(availableLocale, entry.englishPath)),
          ] as const)
        );
        const xDefaultHref =
          hrefByLocale.get(defaultLocale) ??
          hrefByLocale.get(locale) ??
          hrefByLocale.values().next().value ??
          buildAbsoluteUrl(entry.englishPath);
        const alternateLinks = HREFLANG_VARIANTS
          .filter((variant) => hrefByLocale.has(variant.locale))
          .map(
            (variant) =>
              `<xhtml:link rel="alternate" hreflang="${escapeXml(variant.hreflang)}" href="${escapeXml(
                hrefByLocale.get(variant.locale) as string
              )}" />`
          )
          .concat(
            xDefaultHref ? [`<xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(xDefaultHref)}" />`] : []
          )
          .join('\n    ');
        lines.push(`    ${alternateLinks}`);
      }
      lines.push('  </url>');
      return lines.join('\n');
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${body}\n</urlset>`;
}

export async function buildSitemapIndexXml(readVideoRevision = getVideoSitemapLastModified): Promise<string> {
  const entries: Array<{ loc: string; lastModified?: string }> = [];

  const [canonicalEntries, videoRevision] = await Promise.all([getCanonicalPathEntries(), readVideoRevision()]);
  for (const locale of LOCALES) {
    const localeEntries = projectLocaleEntries(locale, canonicalEntries);
    const sitemapPath = LOCALE_SITEMAP_PATHS[locale];
    const fileName = getSitemapFileName(sitemapPath);
    const computedLastMod = getLatestEntryDate(localeEntries);
    entries.push({
      loc: buildAbsoluteUrl(sitemapPath),
      lastModified: getLatestEntryDate([
        { lastModified: getManualSitemapLastModified(fileName) },
        { lastModified: computedLastMod },
      ]),
    });
  }

  const modelsPath = '/sitemap-models.xml';
  const modelsFileName = getSitemapFileName(modelsPath);
  const modelsLastMod = getLatestEntryDate([
    { lastModified: getManualSitemapLastModified(modelsFileName) },
    { lastModified: getModelsSitemapLastModified() },
  ]);
  entries.push({
    loc: buildAbsoluteUrl(modelsPath),
    lastModified: modelsLastMod,
  });

  const videoPagesPath = '/sitemap-video-pages.xml';
  const videoPath = '/sitemap-video.xml';
  for (const path of [videoPagesPath, videoPath]) {
    entries.push({
      loc: buildAbsoluteUrl(path),
      lastModified: getLatestEntryDate([
        { lastModified: getManualSitemapLastModified(getSitemapFileName(path)) },
        { lastModified: videoRevision },
      ]),
    });
  }

  const body = entries
    .map(({ loc, lastModified }) => {
      const lastmodLine = lastModified ? `    <lastmod>${escapeXml(lastModified)}</lastmod>\n` : '';
      return `  <sitemap>\n    <loc>${escapeXml(loc)}</loc>\n${lastmodLine}  </sitemap>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>`;
}

export async function buildModelsSitemapXmlFromRoster(
  roster: readonly ModelSitemapRosterEntry[],
  options: ModelRouteProjectionOptions = {},
): Promise<string> {
  const entries: string[] = [];

  buildModelRouteEntriesFromRoster(roster, options).forEach((modelRoute) => {
    const englishPath = modelRoute.englishPath;
    const localizedEntries = (modelRoute.locales ?? []).map((locale) => ({
      locale,
      url: buildAbsoluteUrl(localizePathFromEnglish(locale, englishPath)),
    }));
    const xDefaultHref =
      localizedEntries.find((entry) => entry.locale === defaultLocale)?.url ?? localizedEntries[0]?.url ?? buildAbsoluteUrl(englishPath);
    localizedEntries.forEach((record) => {
      const lastModified = formatLastModified(modelRoute.lastModifiedByLocale?.[record.locale]);
      const hrefByLocale = new Map(localizedEntries.map((entry) => [entry.locale, entry.url] as const));
      const alternateLinks = HREFLANG_VARIANTS
        .filter((variant) => hrefByLocale.has(variant.locale))
        .map(
          (variant) =>
            `<xhtml:link rel="alternate" hreflang="${escapeXml(variant.hreflang)}" href="${escapeXml(
              hrefByLocale.get(variant.locale) as string
            )}" />`
        )
        .concat(
          xDefaultHref ? [`<xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(xDefaultHref)}" />`] : []
        )
        .join('\n    ');
      const lines = [`  <url>`, `    <loc>${escapeXml(record.url)}</loc>`];
      if (lastModified) {
        lines.push(`    <lastmod>${escapeXml(lastModified)}</lastmod>`);
      }
      lines.push(`    ${alternateLinks}`, '  </url>');
      entries.push(lines.join('\n'));
    });
  });

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join(
    '\n'
  )}\n</urlset>`;
}

export async function buildModelsSitemapXml(): Promise<string> {
  return buildModelsSitemapXmlFromRoster(modelRoster);
}
