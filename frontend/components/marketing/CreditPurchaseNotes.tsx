import NextLink from 'next/link';
import { ChevronDown } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import { Link } from '@/i18n/navigation';
import { MiloCreditOffer } from './MiloCreditOffer';

type CreditPurchaseNotesCopy = {
  locale: AppLocale;
  title: string;
  items: Array<{ title: string; body: string }>;
  links: { termsHref: string; terms: string; refunds: string; support: string; studio: string };
};

type Props = { copy: CreditPurchaseNotesCopy; location: 'pricing' | 'payg' };

export function CreditPurchaseNotes({ copy, location }: Props) {
  const linkClass = 'inline-flex min-h-11 items-center text-sm font-semibold text-brand hover:underline';
  return (
    <>
      <MiloCreditOffer locale={copy.locale} location={location} />
      <details className="group/terms mt-4 border-y border-hairline">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 text-base font-semibold text-text-primary [&::-webkit-details-marker]:hidden">
          {copy.title}<ChevronDown aria-hidden className="h-4 w-4 group-open/terms:rotate-180" />
        </summary>
        <dl className="mt-2 grid gap-5 md:grid-cols-3">
          {copy.items.map((item) => (
            <div key={item.title}>
              <dt className="text-sm font-semibold text-text-primary">{item.title}</dt>
              <dd className="mt-2 text-sm leading-6 text-text-secondary">{item.body}</dd>
            </div>
          ))}
        </dl>
        <div className="my-3 flex flex-wrap gap-x-6 gap-y-1">
          <Link href={copy.links.termsHref} className={linkClass}>{copy.links.terms}</Link>
          <NextLink href="/return-policy#refund-review" className={linkClass}>{copy.links.refunds}</NextLink>
          <Link href="/contact" className={linkClass}>{copy.links.support}</Link>
          <Link href="/studio" className={linkClass}>{copy.links.studio}</Link>
        </div>
      </details>
    </>
  );
}
