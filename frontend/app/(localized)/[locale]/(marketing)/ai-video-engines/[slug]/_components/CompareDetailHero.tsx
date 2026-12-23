import { PageUpdate } from '@/components/seo/PageUpdate';
import type { ReactNode } from 'react';
import type { AppLocale } from '@/i18n/locales';
import { getCompareEditorialCopy } from '../_lib/compare-editorial-copy';
import { ArrowLeft } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { ComparePageCopy } from '../_lib/compare-page-copy';
import { formatEngineName, formatTemplate } from '../_lib/compare-page-helpers';
import type { ComparePagePresentation } from '../_lib/compare-page-overrides-types';
import type { ComparePricingDisplay, EngineCatalogEntry } from '../_lib/compare-page-types';
import { formatCompareReferencePrice } from '../_lib/compare-pricing-copy';

type CompareDetailHeroProps = {
  activeLocale: AppLocale;
  dateModified?: string;
  compareCopy: ComparePageCopy;
  compareHubHref: string;
  duel?: ReactNode;
  heroIntroTemplate: string;
  left: EngineCatalogEntry;
  pageOverride?: ComparePagePresentation | null;
  prelaunchNotice: { title: string; body: string } | null;
  pricing: { left: ComparePricingDisplay; right: ComparePricingDisplay };
  right: EngineCatalogEntry;
};

export function CompareDetailHero({
  activeLocale,
  compareCopy,
  compareHubHref,
  dateModified,
  duel,
  heroIntroTemplate,
  left,
  pageOverride,
  prelaunchNotice,
  pricing,
  right,
}: CompareDetailHeroProps) {
  const copy = getCompareEditorialCopy(activeLocale);
  const leftName = formatEngineName(left);
  const rightName = formatEngineName(right);
  const referencePrice = pageOverride?.showReferencePrice
    ? formatCompareReferencePrice({ name: leftName, pricing: pricing.left }, { name: rightName, pricing: pricing.right }, activeLocale)
    : null;
  return (
    <>
      <div className={duel ? 'compare-back is-illustrated' : 'compare-back'}>
        <Link href={compareHubHref} className="inline-flex items-center gap-2 font-semibold text-brand hover:text-brandHover">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          {compareCopy.hero?.back ?? 'Back to comparisons'}
        </Link>
      </div>
      {duel}
      <header className={duel ? 'compare-opening compare-after-duel' : 'compare-opening'}>
        <p className={duel ? 'sr-only' : 'text-xs font-semibold uppercase tracking-micro text-text-muted'}>
          {compareCopy.hero?.kicker ?? 'Compare engines'}
        </p>
        {!duel && <h1 className="mt-3 text-[34px] font-semibold leading-[1.08] tracking-normal text-text-primary sm:text-[46px]">
          <span>{leftName}</span><span className="compare-title-vs"> vs </span><span>{rightName}</span>
        </h1>}
        <p className="compare-opening-intro">
          {pageOverride?.decisionSummary ?? copy.intro}
          {referencePrice ? <> {referencePrice}</> : null}{' '}
          <a className="whitespace-nowrap text-sm underline underline-offset-4" href="#sources">
            {activeLocale === 'es' ? 'Fuentes' : 'Sources'} <span aria-hidden>↓</span>
          </a>
        </p>
        {dateModified && (
          <div className="mt-2 text-xs text-text-secondary">
            MaxVideoAI <span aria-hidden="true">·</span>{' '}
            <PageUpdate day={dateModified} locale={activeLocale} subject="comparison" />
          </div>
        )}
        {pageOverride?.decisionLinks?.length ? (
          <nav aria-label={activeLocale === 'fr' ? 'Comparatifs associés' : activeLocale === 'es' ? 'Comparativas relacionadas' : 'Related comparisons'} className="compare-decision-links">
            {pageOverride.decisionLinks.map(link => <Link key={link.href} href={link.href}>{link.label}</Link>)}
          </nav>
        ) : null}
        <details className="compare-context">
          <summary>{copy.context}<span aria-hidden="true"> +</span></summary>
          {pageOverride?.heroIntro && pageOverride?.generationNotice ? (
            <p className="font-semibold">{{
              en: 'Archive · These notes reflect the features, prices and availability at the time of the comparison.',
              fr: 'Archives · Ces notes décrivent les fonctions, les prix et la disponibilité au moment du comparatif.',
              es: 'Archivo · Estas notas reflejan las funciones, los precios y la disponibilidad en el momento de la comparativa.',
            }[activeLocale]}</p>
          ) : null}
          <p>{formatTemplate(heroIntroTemplate, { left: leftName, right: rightName })}</p>
          {pageOverride?.quickVerdict ? <div><h2>{pageOverride.quickVerdict.title}</h2><p>{pageOverride.quickVerdict.body}</p></div> : null}
      {pageOverride?.topCards?.length ? (
        <section className="mt-6 rounded-[24px] border border-hairline bg-surface-2/70 p-4 shadow-sm sm:p-5">
          <div className="grid gap-3 md:grid-cols-2">
            {pageOverride.topCards.map((card) => (
              <article key={card.title} className="rounded-[18px] border border-hairline bg-surface/90 px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-micro text-text-muted">
                  {card.title}
                </p>
                <p className="mt-1.5 text-sm leading-6 text-text-secondary">{card.body}</p>
              </article>
            ))}
          </div>
        </section>
      ) : null}

        </details>
        {prelaunchNotice ? (
          <div className="mx-auto mt-4 max-w-3xl rounded-2xl border border-amber-300/70 bg-amber-50 px-4 py-3 text-left shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-micro text-amber-900">{prelaunchNotice.title}</p>
            <p className="mt-1 text-sm text-amber-950">{prelaunchNotice.body}</p>
          </div>
        ) : null}
      </header>
    </>
  );
}
