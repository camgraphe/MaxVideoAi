import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalVersionBadge } from '@/components/legal/LegalVersionBadge';
import { formatLegalDate, getLegalDocument, LEGAL_FALLBACK_VERSIONS } from '@/lib/legal';
import type { AppLocale } from '@/i18n/locales';
import { TermsArticle } from './_components/TermsArticle';
import { HEADER_COPY, METADATA_COPY } from './_lib/terms-page-copy';
import { resolveLocale } from '@/lib/i18n/server';
import { localizePathFromEnglish } from '@/lib/i18n/paths';
import { readPublicLegalProvider } from '@/server/public-legal-provider';
import { draftLabels, matchesPublicRevision } from '../_lib/public-revision';
import { buildSeoMetadata } from '@/lib/seo/metadata';

export async function generateMetadata(): Promise<Metadata> {
  const locale = (await resolveLocale()) as AppLocale;
  const metadata = METADATA_COPY[locale] ?? METADATA_COPY.en;
  return buildSeoMetadata({
    locale,
    title: metadata.title,
    description: metadata.description,
    hreflangGroup: 'legalTerms',
    englishPath: '/legal/terms',
    availableLocales: ['en', 'fr', 'es'] as AppLocale[],
    ogType: 'article',
    imageAlt: metadata.imageAlt,
  });
}

export default async function TermsPage() {
  const locale = await resolveLocale();
  const document = await getLegalDocument('terms');
  const published = matchesPublicRevision('terms', document, LEGAL_FALLBACK_VERSIONS.terms);
  const version = published && document ? document.version : 'draft';
  const effective = published && document ? formatLegalDate(document.publishedAt, locale) : null;
  const provider = readPublicLegalProvider(locale);
  const header = HEADER_COPY[locale] ?? HEADER_COPY.en;
  const subprocessorsHref = localizePathFromEnglish(locale, '/legal/subprocessors');

  return (
    <div className="stack-gap-lg">
      <header className="stack-gap-sm">
        <h1 className="text-xl font-semibold text-text-primary">{header.title}</h1>
        {published ? (
          <LegalVersionBadge docKey="terms" doc={document} locale={locale} />
        ) : (
          <p data-legal-version="draft">{draftLabels[locale]}</p>
        )}
        <p className="break-words text-base text-text-primary">
          {header.companyLine}{locale === 'fr' ? ' : ' : ': '}
          <span data-nosnippet>{provider.name}</span>.{' '}
          <Link href={localizePathFromEnglish(locale, '/legal/mentions')} className="text-brand underline hover:text-brandHover">
            {header.mentionsLabel}
          </Link>
        </p>
        <p className="text-sm text-text-secondary">
          {header.contactLabel}{' '}
          <a href={`mailto:${provider.email}`} className="font-medium underline">{provider.email}</a>
        </p>
      </header>
      <TermsArticle locale={locale} version={version} effective={effective} subprocessorsHref={subprocessorsHref} />
    </div>
  );
}
