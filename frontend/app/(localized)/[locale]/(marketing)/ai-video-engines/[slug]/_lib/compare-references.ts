import type { AppLocale } from '@/i18n/locales';
import { buildMetadataUrls } from '@/lib/metadataUrls';
import { getPublicEvidenceUrl } from '@/lib/seo/public-evidence-url';
import { formatEngineName } from './compare-page-engine-formatting';
import type { EngineCatalogEntry } from './compare-page-types';

type Source = { name: string; urls: string[] };

// Promote at most one public technical reference per model. Keep the full
// bibliography, including provenance notes, in the specification table.
const documentationHosts = new Set([
  'ai.google.dev', 'cloud.google.com', 'docs.cloud.google.com', 'developers.openai.com', 'platform.openai.com',
  'ai.byteplus.com', 'docs.byteplus.com', 'seed.bytedance.com', 'docs.x.ai', 'docs.bfl.ai', 'docs.ltx.io',
  'docs.lumalabs.ai', 'docs.agents.lumalabs.ai', 'www.alibabacloud.com', 'help.aliyun.com',
  'kling.ai', 'docs.modelstudio.console.alibabacloud.com',
]);

function isDocumentation(value: string) {
  if (!getPublicEvidenceUrl(value)) return false;
  const url = new URL(value);
  // The old ModelArk 2.5 page now redirects to 2.6. Prefer the
  // version-specific launch material already listed in the sources.
  if (url.hostname === 'docs.byteplus.com' && /\/seedance-2-5\/?$/i.test(url.pathname)) return false;
  return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
    !url.search && documentationHosts.has(url.hostname) && url.pathname.length > 1;
}

export function comparisonReferences(
  locale: AppLocale, left: EngineCatalogEntry, right: EngineCatalogEntry, sources: Source[],
) {
  return [left, right].map(entry => {
    const urls = sources.find(source => source.name === entry.marketingName)?.urls.filter(isDocumentation) ?? [];
    const documentation = urls.find(url => new URL(url).pathname.includes(entry.modelSlug)) ?? urls[0];
    return {
      name: formatEngineName(entry),
      profile: buildMetadataUrls(locale, undefined, { englishPath: `/models/${entry.modelSlug}` }).canonical,
      documentation,
    };
  });
}

export type ComparisonReferences = ReturnType<typeof comparisonReferences>;

export function comparisonEvidenceSchema(locale: AppLocale, references: ComparisonReferences) {
  const documents = new Set(references.flatMap(r => r.documentation ? [r.documentation] : []));
  return {
    inLanguage: locale,
    about: references.map(({ name, profile }) => ({ '@type': 'Thing', name, url: profile })),
    ...(documents.size ? { citation: [...documents].map(url => ({ '@type': 'WebPage', url })) } : {}),
  };
}
