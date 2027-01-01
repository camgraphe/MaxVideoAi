import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalVersionBadge } from '@/components/legal/LegalVersionBadge';
import { formatLegalDate, getLegalDocument, LEGAL_FALLBACK_VERSIONS } from '@/lib/legal';
import type { AppLocale } from '@/i18n/locales';
import { PrivacyArticle } from './_components/PrivacyArticle';
import { HEADER_COPY, METADATA_COPY } from './_lib/privacy-page-copy';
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
    hreflangGroup: 'legalPrivacy',
    englishPath: '/legal/privacy',
    availableLocales: ['en', 'fr', 'es'] as AppLocale[],
    ogType: 'article',
    imageAlt: metadata.imageAlt,
  });
}

export default async function PrivacyPage() {
  const locale = await resolveLocale();
  const document = await getLegalDocument('privacy');
  const published = matchesPublicRevision('privacy', document, LEGAL_FALLBACK_VERSIONS.privacy);
  const version = published && document ? document.version : 'draft';
  const effective = published && document ? formatLegalDate(document.publishedAt, locale) : null;
  const provider = readPublicLegalProvider(locale);
  const header = HEADER_COPY[locale] ?? HEADER_COPY.en;
  const links = {
    mentionsHref: localizePathFromEnglish(locale, '/legal/mentions'),
    subprocessorsHref: localizePathFromEnglish(locale, '/legal/subprocessors'),
    cookiesHref: localizePathFromEnglish(locale, '/legal/cookies-list'),
  };

  return (
    <div className="stack-gap-lg">
      <header className="stack-gap-sm">
        <h1 className="text-xl font-semibold text-text-primary">{header.title}</h1>
        {published ? (
          <LegalVersionBadge docKey="privacy" doc={document} locale={locale} />
        ) : (
          <p data-legal-version="draft">{draftLabels[locale]}</p>
        )}
        <p className="break-words text-base text-text-primary">
          {header.companyLine}{locale === 'fr' ? ' : ' : ': '}
          <span data-nosnippet>{provider.name}</span>.{' '}
          <Link href={links.mentionsHref} className="text-brand underline hover:text-brandHover">
            {header.mentionsLabel}
          </Link>
        </p>
        <p className="text-sm text-text-secondary">
          {header.contactLabel}{' '}
          <a href={`mailto:${provider.email}`} className="font-medium underline">{provider.email}</a>
        </p>
      </header>
      <PrivacyArticle locale={locale} version={version} effective={effective} links={links} />
    </div>
  );
}
