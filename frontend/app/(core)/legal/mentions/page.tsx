import type { Metadata } from 'next';
import Link from 'next/link';
import { resolveLocale } from '@/lib/i18n/server';
import { localizePathFromEnglish } from '@/lib/i18n/paths';
import { buildSeoMetadata } from '@/lib/seo/metadata';
import { readPublicLegalNotice } from '@/server/public-legal-provider';
import { getNoticeCopy } from './_lib/copy';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await resolveLocale();
  const copy = getNoticeCopy(locale);
  return buildSeoMetadata({
    locale,
    title: copy.title,
    description: copy.description,
    hreflangGroup: 'legalMentions',
    englishPath: '/legal/mentions',
    availableLocales: ['en', 'fr', 'es'],
    ogType: 'article',
    imageAlt: copy.title,
  });
}

export default async function MentionsLegalesPage() {
  const locale = await resolveLocale();
  const copy = getNoticeCopy(locale);
  const provider = readPublicLegalNotice(locale);
  const path = (href: string) => localizePathFromEnglish(locale, href);
  const linkStyle = 'text-brand underline hover:text-brandHover';
  const heading = 'text-lg font-semibold text-text-primary';
  const fields: [label: string, value: React.ReactNode, personal?: boolean][] = [
    [copy.brand, 'MaxVideoAI'],
    [copy.name, provider.name, true],
    [provider.sharedAddress ? copy.sharedAddress : copy.address, provider.establishment, true],
    [copy.taxId, provider.taxId, true],
    [copy.register, provider.register, true],
    [copy.email, <a key="email" href={`mailto:${provider.email}`} className={linkStyle}>{provider.email}</a>],
    [copy.complaints, provider.sharedAddress ? null : provider.complaints, true],
  ];
  const documents = [
    [copy.terms, path('/legal/terms')],
    [copy.prices, path('/pricing')],
    [copy.refunds, '/return-policy#refund-review'],
    [copy.privacy, path('/legal/privacy')],
  ] as const;

  return (
    <article className="stack-gap-lg break-words text-base leading-relaxed text-text-secondary">
      <header className="stack-gap-sm">
        <h1 className="text-xl font-semibold text-text-primary">{copy.title}</h1>
        <p>{copy.intro}</p>
      </header>
      <section id="provider" className="space-y-2">
        <h2 className={heading}>{copy.details}</h2>
        <dl className="space-y-2">
          {fields.map(([label, value, personal]) => value && (
            <div key={label} data-nosnippet={personal ? '' : undefined}>
              <dt className="font-semibold">{label}</dt>
              <dd className="text-text-primary">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section id="complaints" className="space-y-2">
        <h2 className={heading}>{copy.help}</h2>
        <p>{copy.helpBody}</p>
        <p><Link href={path('/contact')} className={linkStyle}>{copy.contact}</Link></p>
        <p><Link href={path('/legal') + '#consumer-contact'} className={linkStyle}>{copy.enquiries}</Link></p>
      </section>
      <section className="space-y-2">
        <h2 className={heading}>{copy.previous}</h2>
        <p>{copy.history}</p>
      </section>
      <section className="space-y-2">
        <h2 className={heading}>{copy.documents}</h2>
        <ul>{documents.map(([label, href]) => (
          <li key={href}><Link href={href} className={linkStyle}>{label}</Link></li>
        ))}</ul>
      </section>
      <section className="space-y-2">
        <h2 className={heading}>{copy.rights}</h2>
        <p>{copy.host} <a href="https://vercel.com" className={linkStyle}>Vercel Inc.</a>.</p>
        <p>{copy.ip}</p>
      </section>
    </article>
  );
}
