import { labelCompareMetric } from './CompareScoreGrid';
import type { AppLocale } from '@/i18n/locales';
import { Link } from '@/i18n/navigation';
import { getBenchmarkScoreReviewCopy } from '@/lib/benchmark-score-review';
import { getBenchmarkLaunchScoreDisplay } from '@/lib/benchmark-launch-reviews';
import type { SelectOption } from '@/components/ui/SelectMenu';
import { CompareEngineSelector } from '../CompareEngineSelector.client';
import type { ComparePageCopy } from '../_lib/compare-page-copy';
import {
  type CompareMetric,
} from '../_lib/compare-page-scorecard';
import {
  formatEngineName,
} from '../_lib/compare-page-helpers';
import type { EngineCatalogEntry } from '../_lib/compare-page-types';
import { formatLaunchReviewScore, formatScoreDate, SCORE_TEXT, type ComparisonLaunchReview } from '../_lib/compare-score-copy';

type EngineHeroCardProps = {
  duel: boolean;
  activeLocale: AppLocale;
  compareCopy: ComparePageCopy;
  comparisonMetrics: CompareMetric[];
  engineScoresBySlug: Record<string, number>;
  engineScoreReviewsBySlug?: Record<string, 'editorial-estimated'>;
  launchEditorialReviews?: ComparisonLaunchReview[];
  entry: EngineCatalogEntry;
  other: EngineCatalogEntry;
  options: SelectOption[];
  overall: number | null;
  side: 'left' | 'right';
};

export function CompareModelNotes({
  activeLocale, comparisonMetrics, side, entry, review, estimated,
}: Pick<EngineHeroCardProps, 'activeLocale' | 'comparisonMetrics' | 'side' | 'entry'> & {
  review?: ComparisonLaunchReview;
  estimated?: boolean;
}) {
  const value = (metric: CompareMetric) => side === 'left' ? metric.leftValue : metric.rightValue;
  const strengths = comparisonMetrics.filter(metric => typeof value(metric) === 'number')
    .sort((a, b) => (value(b) ?? 0) - (value(a) ?? 0)).slice(0, 2)
    .map(metric => labelCompareMetric(metric, activeLocale)).join(', ');

  return (
    <>
      {estimated ? <Link href={{ pathname: '/benchmarks', hash: `review-${entry.modelSlug}` }} className="text-xs text-brand underline underline-offset-2">{getBenchmarkScoreReviewCopy(activeLocale).method}</Link> : null}
      {strengths && !review ? (
        <p className="compare-model-strengths">
          <span className="font-semibold text-text-primary">
            {activeLocale === 'fr' ? 'Mieux noté sur' : activeLocale === 'es' ? 'Mejor valorado en' : 'Higher-rated areas'}:
          </span>{' '}
          {strengths}
        </p>
      ) : null}
    </>
  );
}

function EngineHeroCard({
  duel,
  activeLocale,
  comparisonMetrics,
  engineScoresBySlug,
  engineScoreReviewsBySlug,
  launchEditorialReviews,
  entry,
  other,
  options,
  overall,
  side,
}: EngineHeroCardProps) {
  const review = launchEditorialReviews?.find(item => item.modelSlug === entry.modelSlug);
  const estimated = !review && engineScoreReviewsBySlug?.[entry.modelSlug] === 'editorial-estimated';
  const score = review?.score ?? overall;
  const localized = duel || Boolean(launchEditorialReviews?.length);
  const formattedScore = score === null ? '—' : localized ? formatLaunchReviewScore(score, activeLocale) : score.toFixed(1);
  const text = SCORE_TEXT[activeLocale];
  return (
    <article className={`compare-model-card compare-model-card--${side}`}>
      <div className="compare-model-identity">
        <div className="compare-model-main">
          <div className="compare-model-choice">
            <h2 className="sr-only">{formatEngineName(entry)}</h2>
            <CompareEngineSelector
              duel={duel}
              options={options}
              value={entry.modelSlug}
              otherValue={other.modelSlug}
              side={side}
              engineScores={engineScoresBySlug}
              engineScoreReviews={engineScoreReviewsBySlug}
              engineLaunchScores={getBenchmarkLaunchScoreDisplay(activeLocale)}
            />
          </div>
          <div className="compare-model-score">
            {score === null ? (
              <a href="#specs" className="text-sm font-semibold underline underline-offset-4">
                {{ en: 'View specifications', fr: 'Voir les caractéristiques', es: 'Ver especificaciones' }[activeLocale]}
              </a>
            ) : (
              <>
                <span>{estimated && <span className="compare-estimate">≈</span>}{formattedScore}</span><small>/10</small>
                <em>
                  {review ? text.launchReviewLabel : estimated ? getBenchmarkScoreReviewCopy(activeLocale).label : activeLocale === 'fr' ? 'Note éditoriale' : activeLocale === 'es' ? 'Nota editorial' : 'Editorial score'}
                  {review ? <> <time className="block" dateTime={review.date}>{formatScoreDate(review.date, activeLocale, text.missingDate)}</time></> : null}
                </em>
              </>
            )}
          </div>
        </div>
        {!duel && <CompareModelNotes {...{ activeLocale, comparisonMetrics, side, entry, review, estimated }} />}
      </div>
    </article>
  );
}

type CompareEngineHeroCardsProps = {
  duel: boolean;
  activeLocale: AppLocale;
  compareCopy: ComparePageCopy;
  comparisonMetrics: CompareMetric[];
  engineScoresBySlug: Record<string, number>;
  engineScoreReviewsBySlug?: Record<string, 'editorial-estimated'>;
  launchEditorialReviews?: ComparisonLaunchReview[];
  left: EngineCatalogEntry;
  leftOverall: number | null;
  resolvedLeftOptions: SelectOption[];
  resolvedRightOptions: SelectOption[];
  right: EngineCatalogEntry;
  rightOverall: number | null;
};

export function CompareEngineHeroCards({
  duel,
  activeLocale,
  compareCopy,
  comparisonMetrics,
  engineScoresBySlug,
  engineScoreReviewsBySlug,
  launchEditorialReviews,
  left,
  leftOverall,
  resolvedLeftOptions,
  resolvedRightOptions,
  right,
  rightOverall,
}: CompareEngineHeroCardsProps) {
  return (
    <section className={duel ? 'compare-models compare-duel' : 'compare-models'}>
      {duel && (
        <h1 className="compare-duel-heading">
          <span className="sr-only">{formatEngineName(left)}</span> vs <span className="sr-only">{formatEngineName(right)}</span>
        </h1>
      )}
      <div className="relative grid gap-4 md:grid-cols-2">
        <EngineHeroCard
          duel={duel}
          activeLocale={activeLocale}
          compareCopy={compareCopy}
          comparisonMetrics={comparisonMetrics}
          engineScoresBySlug={engineScoresBySlug}
          engineScoreReviewsBySlug={engineScoreReviewsBySlug}
          launchEditorialReviews={launchEditorialReviews}
          entry={left}
          options={resolvedLeftOptions}
          other={right}
          overall={leftOverall}
          side="left"
        />
        <EngineHeroCard
          duel={duel}
          activeLocale={activeLocale}
          compareCopy={compareCopy}
          comparisonMetrics={comparisonMetrics}
          engineScoresBySlug={engineScoresBySlug}
          engineScoreReviewsBySlug={engineScoreReviewsBySlug}
          launchEditorialReviews={launchEditorialReviews}
          entry={right}
          options={resolvedRightOptions}
          other={left}
          overall={rightOverall}
          side="right"
        />
      </div>
    </section>
  );
}
