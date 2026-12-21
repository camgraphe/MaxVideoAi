import type { ComparisonLaunchReview } from '../_lib/compare-score-copy';
import type { CompareMetric } from '../_lib/compare-page-scorecard';
import type { ReactNode } from 'react';
import { CompareDuelCover } from './CompareDuelCover.client';
import { samePromptText } from '../_lib/compare-same-prompt-copy';
import { ArrowUpRight, ChartNoAxesColumn, Clapperboard, SlidersHorizontal, Tag } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/locales';
import { getExamplesHref } from '@/lib/examples-links';
import { EngineIcon } from '@/components/ui/EngineIcon';
import { formatEngineName } from '../_lib/compare-page-helpers';
import type { EngineCatalogEntry } from '../_lib/compare-page-types';
import type { CompareGalleryVideo } from '../_lib/compare-gallery-data';
import { getCompareEditorialCopy, getCompareDetailActions } from '../_lib/compare-editorial-copy';
import { CompareModelNotes } from './CompareEngineHeroCards';
import { CompareGalleryCard } from './CompareGalleryCard.client';
import { CompareGalleryReader } from './CompareGalleryReader.client';

export function CompareModelGalleries({
  locale, left, right, galleries, hero, hasSamePrompt,
  comparisonMetrics, launchEditorialReviews, engineScoreReviewsBySlug,
}: {
  comparisonMetrics: CompareMetric[];
  launchEditorialReviews: ComparisonLaunchReview[];
  engineScoreReviewsBySlug?: Record<string, 'editorial-estimated'>;
  hero?: ReactNode; hasSamePrompt: boolean;
  locale: AppLocale; left: EngineCatalogEntry; right: EngineCatalogEntry;
  galleries: { left: CompareGalleryVideo[]; right: CompareGalleryVideo[] };
}) {
  const copy = getCompareEditorialCopy(locale);
  const groups = [['left', left], ['right', right]] as const;
  const videos = groups.flatMap(([side, entry]) =>
    galleries[side].map(({ id, href }) => ({ id, href, engine: entry.modelSlug })),
  );
  const selectLabel = { en: 'Show example', fr: 'Afficher l’exemple', es: 'Mostrar ejemplo' }[locale];
  const actions = getCompareDetailActions(locale);
  const heading = <div className="compare-gallery-heading">
    <h2 className={hero ? 'sr-only' : undefined}>{copy.examples}</h2><p>{copy.galleryNote}</p>
    {hero && <nav aria-label={actions.jump}>
      <a href="#scores"><ChartNoAxesColumn size={17} aria-hidden />{actions.scores}</a>
      {hasSamePrompt && <a href="#same-prompt"><Clapperboard size={17} aria-hidden />{samePromptText[locale].heading}</a>}
      <a href="#pricing"><Tag size={16} aria-hidden />{actions.pricing}</a>
      <a href="#specs"><SlidersHorizontal size={16} aria-hidden />{copy.specs}</a>
    </nav>}
  </div>;
  return <section className={hero ? 'compare-galleries compare-illustrated' : 'compare-galleries'} id="examples">
    {!hero && heading}
    <CompareGalleryReader key={videos.map(video => video.id).join('/')} locale={locale} videos={videos}>
      <div className={hero ? 'compare-duel-stage' : undefined}>
      {hero && <>
        <div className="compare-duel-images">
          {groups.map(([side, entry]) => (
            <CompareDuelCover key={side} side={side} name={formatEngineName(entry)} watchLabel={copy.watch}
              items={galleries[side].map(({ id, href, duration, poster, engineLabel }) => ({ id, href, duration, poster, engineLabel }))} />
          ))}
        </div>
        {hero}
      </>}
      <div className="compare-gallery-pair">
        {groups.map(([side, entry]) => {
          const name = formatEngineName(entry);
          const review = launchEditorialReviews.find(item => item.modelSlug === entry.modelSlug);
          const originalModels = [...new Set(galleries[side].map(item => item.engineLabel).filter(label => label && label !== name))];
          const originalLabel = locale === 'fr' ? 'Modèles des exemples' : locale === 'es' ? 'Modelos de los ejemplos' : 'Models used in these examples';
          return <article key={entry.modelSlug} aria-label={`${copy.examples} · ${name}`}>
            <h3 className={hero ? 'sr-only' : undefined}>{!hero && <EngineIcon engine={{ id: entry.engineId, brandId: entry.brandId, label: name }} size={28} framed={false} />}{name}</h3>
            {originalModels.length ? <p>{originalLabel}: {originalModels.join(', ')}</p> : null}
            {galleries[side].length ? <div className="compare-gallery-strip">
              {galleries[side].map((item, index) => (
                <CompareGalleryCard key={item.id} item={item} name={item.engineLabel || name}
                  side={hero ? side : undefined} first={index === 0} selectLabel={selectLabel} watchLabel={copy.watch} />
              ))}
            </div> : <p className="compare-gallery-empty">{copy.empty}</p>}
            <div className="compare-gallery-links">
              {hero && <Link href={{ pathname: '/models/[slug]', params: { slug: entry.modelSlug } }}
                className="compare-gallery-link" prefetch={false}>{name}<ArrowUpRight size={14} aria-hidden /></Link>}
              <Link href={getExamplesHref(entry.modelSlug) ?? '/examples'} prefetch={false} className="compare-gallery-link">{copy.allExamples}{hero && <span className="sr-only"> · {name}</span>}<ArrowUpRight size={16} aria-hidden="true" /></Link>
            </div>
            {hero && <CompareModelNotes activeLocale={locale} comparisonMetrics={comparisonMetrics} side={side} entry={entry}
              review={review} estimated={!review && engineScoreReviewsBySlug?.[entry.modelSlug] === 'editorial-estimated'} />}
          </article>;
        })}
      </div>
      </div>
    </CompareGalleryReader>
    {hero && heading}
  </section>;
}
