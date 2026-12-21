import { formatScoreDate, SCORE_TEXT, type ComparisonLaunchReview } from '../_lib/compare-score-copy';
import { getCompareEditorialCopy, getCompareDetailActions } from '../_lib/compare-editorial-copy';
import { ChevronDown } from 'lucide-react';
import { BenchmarkMethodologyLink } from '@/components/marketing/BenchmarkMethodologyLink';
import type { AppLocale } from '@/i18n/locales';
import { Link } from '@/i18n/navigation';
import { getBenchmarkScoreReviewCopy, type BenchmarkScoreReview } from '@/lib/benchmark-score-review';
import type { CompareDetailLabels, ComparePageCopy } from '../_lib/compare-page-copy';
import type { EngineAccent } from '../_lib/compare-page-helpers';
import {
  formatEngineName,
  formatTemplate,
} from '../_lib/compare-page-helpers';
import type { CompareMetric } from '../_lib/compare-page-scorecard';
import type { EngineCatalogEntry } from '../_lib/compare-page-types';
import { CompareGenerateCard } from './CompareGenerateCard';
import { CompareScoreGrid, orderCompareMetrics } from './CompareScoreGrid';
import { CompareScoreActions } from './CompareScoreActions.client';


type CompareScorecardSectionProps = {
  activeLocale: AppLocale;
  leftScoreReview?: BenchmarkScoreReview | null;
  rightScoreReview?: BenchmarkScoreReview | null;
  comparisonMarkdown: string;
  canonicalUrl: string;
  compareCopy: ComparePageCopy;
  comparisonMetrics: CompareMetric[];
  criteriaCount: number;
  generateWithLabel: string;
  labels: CompareDetailLabels;
  left: EngineCatalogEntry;
  leftAccent: EngineAccent;
  leftCanGenerate: boolean;
  leftScoreUpdated: string | null;
  right: EngineCatalogEntry;
  rightAccent: EngineAccent;
  rightCanGenerate: boolean;
  rightScoreUpdated: string | null;
  scorecardCriteriaLabel: string;
  scorecardProvisionalNote: string | null;
  launchEditorialReviews?: ComparisonLaunchReview[];
};

export function CompareScorecardSection({
  activeLocale, comparisonMarkdown, canonicalUrl, leftScoreReview, rightScoreReview,
  compareCopy,
  comparisonMetrics,
  criteriaCount,
  generateWithLabel,
  labels,
  left,
  leftCanGenerate,
  leftScoreUpdated,
  right,
  rightCanGenerate,
  rightScoreUpdated,
  scorecardProvisionalNote,
  launchEditorialReviews = [],
}: CompareScorecardSectionProps) {
  const copy = getCompareEditorialCopy(activeLocale);
  const actions = getCompareDetailActions(activeLocale);
  const text = SCORE_TEXT[activeLocale];
  const withLaunchEditorialReview = launchEditorialReviews.length > 0;
  const orderedMetrics = orderCompareMetrics(comparisonMetrics);
  const mainMetrics = orderedMetrics.slice(0, 6);
  const remainingMetrics = orderedMetrics.slice(6);
  const leftName = formatEngineName(left);
  const rightName = formatEngineName(right);
  return (
    <>
      <div id="scores" className="compare-score-panel">
        <div className="compare-score-intro">
          <h2 className="compare-chapter">
            {copy.scoreTitle}
          </h2>
          <BenchmarkMethodologyLink locale={activeLocale} variant="pill" />
          <p>{text.subtitle}</p>
          <p className="compare-score-dates">{text.updated}: {leftName} {leftScoreUpdated ? <time dateTime={leftScoreUpdated}>{formatScoreDate(leftScoreUpdated, activeLocale, text.missingDate)}</time> : text.missingDate} · {rightName} {rightScoreUpdated ? <time dateTime={rightScoreUpdated}>{formatScoreDate(rightScoreUpdated, activeLocale, text.missingDate)}</time> : text.missingDate}</p>
          {withLaunchEditorialReview ? (
            <details className="mt-3 text-sm leading-6 text-text-secondary">
              <summary className="cursor-pointer font-semibold text-text-primary">{text.launchReviewLabel}</summary>
              <p>{text.launchCriteria}</p>
              {launchEditorialReviews.map(review => (
                <div key={review.modelSlug} className="mt-2">
                  <p className="font-semibold">{review.modelSlug === left.modelSlug ? leftName : rightName}</p>
                  <p>{review.summary[activeLocale]}</p>
                  <p>{review.criteria.speed_stability.notes[activeLocale]}</p>
                  <Link href={{ pathname: '/benchmarks', hash: `review-${review.modelSlug}` }} className="text-brand underline underline-offset-2">{text.benchmarkDetails}</Link>
                </div>
              ))}
            </details>
          ) : null}
          {[{ entry: left, review: leftScoreReview }, { entry: right, review: rightScoreReview }].map(({ entry, review }) => review ? (
            <div role="note" key={entry.modelSlug} data-score-review="editorial-estimated" className="mt-3 text-sm leading-6 text-text-secondary">
              <p className="font-semibold">{formatEngineName(entry)} · {getBenchmarkScoreReviewCopy(activeLocale).label}</p>
              <p>{review.disclosure[activeLocale]}</p>
              <div className="flex flex-wrap gap-x-4">
                {review.sourceUrl ? <a href={review.sourceUrl} target="_blank" rel="noreferrer noopener" className="text-brand underline underline-offset-2">{getBenchmarkScoreReviewCopy(activeLocale).source}</a> : null}
                <Link href={{ pathname: '/benchmarks', hash: `review-${entry.modelSlug}` }} className="text-brand underline underline-offset-2">{getBenchmarkScoreReviewCopy(activeLocale).method}</Link>
              </div>
            </div>
          ) : null)}
          {scorecardProvisionalNote ? (
            <p className="mt-2 text-xs font-semibold text-text-muted">{scorecardProvisionalNote}</p>
          ) : null}
        </div>
        <CompareScoreGrid left={left} right={right} metrics={mainMetrics} locale={activeLocale} leftName={leftName} rightName={rightName} missingLabel={labels.na} />

        {remainingMetrics.length ? <details className="compare-more-scores" data-comparison-section="scores">
          <summary className="compare-disclosure-trigger">
            <span className="compare-disclosure-copy">
              <small className="compare-when-closed">{actions.shown.replace('{shown}', String(mainMetrics.length)).replace('{total}', String(criteriaCount))}</small>
              <small className="compare-when-open">{actions.shown.replace('{shown}', String(orderedMetrics.length)).replace('{total}', String(criteriaCount))}</small>
              <strong className="compare-when-closed">{actions.more.replace('{count}', String(remainingMetrics.length))}</strong>
              <strong className="compare-when-open">{actions.fewer}</strong>
            </span>
            <span className="compare-disclosure-arrow"><ChevronDown size={22} aria-hidden="true" /></span>
          </summary>
          <CompareScoreGrid left={left} right={right} metrics={remainingMetrics} locale={activeLocale} leftName={leftName} rightName={rightName} missingLabel={labels.na} />
        </details> : null}

        <div className="compare-score-footer">
          <div>
            <p>{withLaunchEditorialReview ? text.benchmarkFormula : text.formula}</p>
            <p>{text.pricing}</p>
          </div>
          <CompareScoreActions locale={activeLocale} markdown={comparisonMarkdown} canonicalUrl={canonicalUrl} />
        </div>

      </div>

      <div id="create" className="compare-generate-links mt-4 grid gap-4 sm:grid-cols-2">
        <CompareGenerateCard
          canGenerate={leftCanGenerate}
          entry={left}
          fullProfileLabel={compareCopy.scorecard?.fullProfile ?? 'Full engine profile'}
          generateButtonLabel={formatTemplate(compareCopy.scorecard?.generateWith ?? 'Generate with {engine}', {
            engine: formatEngineName(left),
          })}
          generateWithLabel={generateWithLabel}
          side="left"
        />
        <CompareGenerateCard
          canGenerate={rightCanGenerate}
          entry={right}
          fullProfileLabel={compareCopy.scorecard?.fullProfile ?? 'Full engine profile'}
          generateButtonLabel={formatTemplate(compareCopy.scorecard?.generateWith ?? 'Generate with {engine}', {
            engine: formatEngineName(right),
          })}
          generateWithLabel={generateWithLabel}
          side="right"
        />
      </div>
    </>
  );
}
