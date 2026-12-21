import type { ComparePageOverride } from '../_lib/compare-page-overrides-types';
import type { CompareGalleryVideo } from '../_lib/compare-gallery-data';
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
  scoreExample?: ComparePageOverride['scoreExample'];
  galleries: { left: CompareGalleryVideo[]; right: CompareGalleryVideo[] };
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
  galleries, scoreExample, activeLocale, comparisonMarkdown, canonicalUrl, leftScoreReview, rightScoreReview,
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
  // Only link an example that the current gallery reader has actually selected.
  const example = scoreExample && [...galleries.left, ...galleries.right].find(video => video.id === scoreExample.videoId);
  const withLaunchEditorialReview = launchEditorialReviews.length > 0;
  const orderedMetrics = orderCompareMetrics(comparisonMetrics);
  const mainMetrics = orderedMetrics.slice(0, 6);
  const remainingMetrics = orderedMetrics.slice(6);
  const leftName = formatEngineName(left);
  const rightName = formatEngineName(right);
  const ungraded = [left, right].filter((_, index) =>
    comparisonMetrics.every(metric => (index === 0 ? metric.leftValue : metric.rightValue) == null)
  );
  const datedScores = [
    { name: leftName, date: leftScoreUpdated },
    { name: rightName, date: rightScoreUpdated },
  ].filter(item => item.date);
  return (
    <>
      <div id="scores" className="compare-score-panel">
        <div className="compare-score-intro">
          <h2 className="compare-chapter">{copy.scoreTitle}</h2>
          <CompareScoreActions locale={activeLocale} markdown={comparisonMarkdown} canonicalUrl={canonicalUrl} />
        </div>
        {ungraded.map(entry => (
          <p key={entry.modelSlug} className="compare-summary">
            {{
              en: `For ${formatEngineName(entry)}, compare features and prices. A dash marks an ungraded criterion. Ratings from earlier versions stay with those versions.`,
              fr: `Pour ${formatEngineName(entry)}, comparez les caractéristiques et les prix. Un tiret indique un critère sans note pour cette version. Les notes des versions précédentes restent distinctes.`,
              es: `Para ${formatEngineName(entry)}, compara las funciones y los precios. Un guion indica un criterio sin nota para esta versión. Las calificaciones de versiones anteriores se mantienen por separado.`,
            }[activeLocale]}
          </p>
        ))}
        <div id="create" className="compare-score-stage">
          <CompareGenerateCard
            video={galleries.left[3] ?? galleries.left[1] ?? galleries.left[0]}
            watchLabel={copy.watch}
            canGenerate={leftCanGenerate}
            entry={left}
            fullProfileLabel={compareCopy.scorecard?.fullProfile ?? 'Full engine profile'}
            generateButtonLabel={formatTemplate(compareCopy.scorecard?.generateWith ?? 'Generate with {engine}', {
              engine: formatEngineName(left),
            })}
            generateWithLabel={generateWithLabel}
            side="left"
          />
          <div className="compare-result">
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

          </div>
          <CompareGenerateCard
            video={galleries.right[3] ?? galleries.right[1] ?? galleries.right[0]}
            watchLabel={copy.watch}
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
        <div className="compare-score-footer">
          <div>
            <p>{text.subtitle}</p>
            {example && scoreExample && (
              <Link href={example.href} prefetch={false} className="text-brand underline underline-offset-2">
                {{ en: 'Watch', fr: 'Voir', es: 'Ver' }[activeLocale]} {scoreExample.title} · {example.engineLabel} · {example.duration} s
              </Link>
            )}
            <details>
              <summary>{{ fr: 'Méthode de notation', es: 'Método de evaluación', en: 'Scoring method' }[activeLocale]}</summary>
              {datedScores.length > 0 && (
                <p className="compare-score-dates">
                  {text.updated}{' '}
                  {datedScores.map(({ name, date }, index) => date && (
                    <span key={name}>{index > 0 && ' · '}{name} <time dateTime={date}>{formatScoreDate(date, activeLocale, text.missingDate)}</time></span>
                  ))}
                </p>
              )}
              <p>{leftScoreReview?.assigned || rightScoreReview?.assigned ? text.assignedFormula : withLaunchEditorialReview ? text.benchmarkFormula : text.formula}</p>
              <p>{text.pricing}</p>
            </details>
          </div>
          <BenchmarkMethodologyLink locale={activeLocale} variant="pill" />
        </div>
        <div className="compare-reviews">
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
      </div>
    </>
  );
}
