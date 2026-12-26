import type { RelatedFilm } from '../_lib/best-for-detail-previews';
import { ChevronRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/locales';
import type { ContentEntry } from '@/lib/content/markdown';
import type { BestForDetailCopy, BestForEntry, EngineCatalogEntry, ExamplePreviewPick, RankedPick, RelatedGuideEntry } from '../_lib/best-for-detail-config';
import { EDITORIAL_COPY as C } from '../_lib/best-for-editorial-copy';
import { AlsoAvailableRow } from './BestForShortlistSections';
import { BestForContent } from './BestForEditorialPanels';
import { CompareCard, RelatedGuidesCard } from './BestForSidebarCards';
import { ExamplesPreview } from './BestForExamplesPreview';
import { BestForModelChoices } from './BestForModelChoices';
import { BestForCreatePaths } from './BestForCreatePaths';
import { ReferenceComparison } from './ReferenceComparison.client';
import './best-for-editorial.css';
import { ReferenceOpening, ReferenceTable } from './ReferenceGuide';
import { guide as reference } from '../_lib/reference-guide';

type BestForDetailViewProps = {
  alsoAvailable: EngineCatalogEntry[];
  chips: string[];
  content: ContentEntry | null;
  copy: BestForDetailCopy;
  criteria: string[];
  entry: BestForEntry;
  examplePicks: ExamplePreviewPick[];
  relatedFilms: RelatedFilm[];
  heroDescription: string;
  heroTitle: string;
  locale: AppLocale;
  rankedPicks: RankedPick[];
  relatedComparisons: string[];
  relatedGuides: RelatedGuideEntry[];
};

export function BestForDetailView({ alsoAvailable, content, copy, entry, examplePicks, relatedFilms, heroDescription, heroTitle, locale, rankedPicks, relatedComparisons, relatedGuides }: BestForDetailViewProps) {
  if (entry.slug === 'reference-to-video') {
    return <div className="bf-editorial rg-guide">
      <ReferenceOpening locale={locale} eyebrow={copy.eyebrow} title={heroTitle} description={heroDescription} films={examplePicks} />
      <ReferenceTable picks={rankedPicks} locale={locale} />
      {locale === 'en' && <ReferenceComparison />}
      <section id="try-a-prompt" className="bf-reading ref-practice" aria-labelledby="rg-practice-title">
        <h2 id="rg-practice-title">{reference.exercise[locale]}</h2>
        <BestForContent content={content} contentComing={copy.contentComing} locale={locale} />
      </section>
      <BestForCreatePaths locale={locale} usecase={entry.slug} />
      <div className="bf-next"><CompareCard comparisons={relatedComparisons.slice(0, 4)} copy={copy} /><RelatedGuidesCard guides={relatedGuides.slice(0, 4)} copy={copy} /></div>
    </div>;
  }
  return <div className="bf-editorial">
    <header className="bf-hero">
      <nav className="bf-breadcrumb" aria-label="Breadcrumb"><Link href="/ai-video-engines/best-for">{copy.eyebrow}</Link><ChevronRight size={13} aria-hidden /><span>{heroTitle}</span></nav>
      <div className="bf-hero-heading"><h1>{heroTitle}</h1><div><p>{heroDescription}</p><a href="#compare-shortlist" className="bf-text-link">{C.choose[locale]}<span aria-hidden>↓</span></a></div></div>
    </header>
    <div>
      <ExamplesPreview picks={examplePicks} locale={locale} />
      {relatedFilms.length > 0 && <div className="bf-more-films">
        <span>{{ en: 'Also watch', fr: 'À voir aussi', es: 'Otros ejemplos' }[locale]}</span>
        {relatedFilms.map(film => <a key={film.href} href={film.href}>{film.title} · {film.model}</a>)}
      </div>}
    </div>
    <BestForModelChoices picks={rankedPicks} locale={locale} usecase={entry.slug} />
    <BestForCreatePaths locale={locale} usecase={entry.slug} />
    <section className="bf-reading" aria-label={C.details[locale]}>
      <h2>{C.details[locale]}</h2><BestForContent content={content} contentComing={copy.contentComing} locale={locale} />
    </section>
    <div className="bf-next"><CompareCard comparisons={relatedComparisons} copy={copy} /><RelatedGuidesCard guides={relatedGuides} copy={copy} /></div>
    {alsoAvailable.length ? <AlsoAvailableRow models={alsoAvailable} copy={copy} /> : null}
  </div>;
}
