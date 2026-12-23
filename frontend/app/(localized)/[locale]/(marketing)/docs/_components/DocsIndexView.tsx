import { AcademyGuides } from '@/components/marketing/AcademyGuides';
import { Link } from '@/i18n/navigation';
import { academyCopy } from '@/lib/academy/copy';
import type { buildMetadataUrls } from '@/lib/metadataUrls';
import type { AppLocale } from '@/i18n/locales';
import { getMcpInternalLink } from '@/lib/mcp-internal-links';
import type { DocsContent, DocsEntry } from '../_lib/docs-index-data';
import { buildDocsIndexViewModel } from '../_lib/docs-index-data';
import { DocsFeedbackSection } from './DocsFeedbackSection';
import { DocsJsonLdScripts } from './DocsJsonLdScripts';
import { DocsLibrarySection } from './DocsLibrarySection';
import { DocsSectionsGrid } from './DocsSectionsGrid';
import { DocsTocNav } from './DocsTocNav';

type DocsMetadataUrls = ReturnType<typeof buildMetadataUrls>;

type DocsIndexViewProps = {
  content: DocsContent;
  docs: DocsEntry[];
  locale: AppLocale;
  metadataUrls: DocsMetadataUrls;
  site: string;
};

export function DocsIndexView({ content, docs, locale, metadataUrls, site }: DocsIndexViewProps) {
  const viewModel = buildDocsIndexViewModel(content, docs);
  const mcpProductLink = getMcpInternalLink(locale, 'docs');

  return (
    <div id="top" className="scroll-smooth">
      <DocsTocNav locale={locale}>
        <div className="stack-gap-lg">
          <header className="academy-header stack-gap-sm">
            <h1 className="text-3xl font-semibold text-text-primary sm:text-5xl">{content.hero.title}</h1>
            <p className="sm:max-w-[62ch] text-base leading-relaxed text-text-secondary">
              {content.hero.subtitle}
            </p>
            <Link currentLocale={locale} prefetch={false} href="/academy" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium">
              <span className="underline underline-offset-4">{academyCopy[locale].docsLink}</span><span aria-hidden>→</span>
            </Link>
          </header>

          <div className="grid gap-6 lg:grid-cols-2">
            <AcademyGuides source="docs" locale={locale} />
            <AcademyGuides source="account" locale={locale} />
          </div>

          <div className="stack-gap-lg">
            <DocsSectionsGrid
              apiNoticeLabel={viewModel.apiNoticeLabel}
              content={content}
              mcpGuide={viewModel.mcpGuide}
              mcpProductLink={mcpProductLink}
              sectionOrder={viewModel.sectionOrder}
              seeAlsoLinks={viewModel.seeAlsoLinks}
            />
            <DocsLibrarySection
              content={content}
              docs={docs}
              libraryDocsLive={viewModel.libraryDocsLive}
              seeAlsoLinks={viewModel.seeAlsoLinks}
            />
          </div>

          <DocsFeedbackSection content={content} />
          {viewModel.lastUpdatedDate ? (
            <p className="text-xs text-text-muted">
              {viewModel.lastUpdatedLabel} <time dateTime={viewModel.lastUpdatedDate}>{viewModel.lastUpdatedDate}</time>
            </p>
          ) : null}
        </div>
        <DocsJsonLdScripts dateModified={viewModel.lastUpdatedDate ?? undefined} content={content} metadataUrls={metadataUrls} site={site} toc={viewModel.toc} />
      </DocsTocNav>
    </div>
  );
}
