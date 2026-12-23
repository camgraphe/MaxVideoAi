import type { AppLocale } from '@/i18n/locales';
import { localeRegions } from '@/i18n/locales';
import { Link } from '@/i18n/navigation';
import { getBenchmarkScoreReviewCopy } from '@/lib/benchmark-score-review';
import { formatBenchmarkLaunchScore, getBenchmarkLaunchReviewCopy } from '@/lib/benchmark-launch-reviews';
import type { BenchmarkCopy } from '../_lib/benchmark-copy';
import type { BenchmarkScoreRow } from '../_lib/benchmark-page-data';

type BenchmarkScoreTableProps = {
  copy: BenchmarkCopy;
  locale: AppLocale;
  rows: BenchmarkScoreRow[];
};

function formatDate(value: string, locale: AppLocale): string {
  return new Intl.DateTimeFormat(localeRegions[locale], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(value));
}

function ScoreValue({ value, estimated, locale }: { value: number | null; estimated: boolean; locale?: AppLocale }) {
  if (value == null) return <span className="text-text-muted">—</span>;
  const width = `${Math.max(0, Math.min(100, value * 10))}%`;
  return (
    <div className="min-w-[72px]">
      <span className="text-sm font-semibold tabular-nums text-text-primary">{estimated ? '≈' : ''}{locale ? formatBenchmarkLaunchScore(value, locale) : value.toFixed(1)}</span>
      <span className="mt-1 block h-1 overflow-hidden rounded-full bg-surface-subtle">
        <span className="block h-full rounded-full bg-brand/70" style={{ width }} />
      </span>
    </div>
  );
}

export function BenchmarkScoreTable({ copy, locale, rows }: BenchmarkScoreTableProps) {
  const reviewCopy = getBenchmarkScoreReviewCopy(locale);
  const launchCopy = getBenchmarkLaunchReviewCopy(locale);
  const estimatedRows = rows.filter((row) => row.review?.status === 'editorial-estimated');
  const launchRows = rows.filter((row) => Boolean(row.launchReview));
  const isLaunchTable = launchRows.length > 0;
  const tableTitle = isLaunchTable ? launchCopy.section : copy.scores.title;
  const tableIntro = isLaunchTable ? launchCopy.method : copy.scores.intro;
  return (
    <div className="overflow-hidden rounded-[24px] border border-hairline bg-surface/80 shadow-card">
      <div className="border-b border-hairline bg-surface-2/45 px-5 py-3">
        <p className="text-xs font-semibold text-text-secondary">{isLaunchTable ? launchCopy.method : copy.scores.source}</p>
      </div>
      <div
        role="region"
        aria-label={tableTitle}
        tabIndex={0}
        className="overflow-x-auto overscroll-x-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [scrollbar-gutter:stable]"
      >
        <table className="min-w-[1180px] w-full border-collapse text-left">
          <caption className="sr-only">{tableIntro}</caption>
          <thead>
            <tr className="border-b border-hairline bg-surface-2/70">
              <th
                scope="col"
                className="sticky left-0 z-10 w-[210px] border-r border-hairline bg-surface-2 px-5 py-4 text-[11px] font-semibold uppercase tracking-[0.16em] text-text-secondary"
              >
                {copy.scores.model}
              </th>
              <th scope="col" className="w-[104px] px-4 py-4 text-[11px] font-semibold uppercase tracking-[0.16em] text-text-secondary">
                {copy.scores.overall}
              </th>
              {copy.scoreLabels.map((metric) => (
                <th key={metric.id} scope="col" className="min-w-[88px] px-3 py-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-text-secondary">
                  {metric.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {rows.map((row) => (
              <tr key={row.modelSlug} id={`score-${row.modelSlug}`} className="group scroll-mt-[calc(var(--header-height)+76px)] transition-colors hover:bg-surface-2/45 target:bg-surface-2">
                <th
                  scope="row"
                  className="sticky left-0 z-10 w-[210px] border-r border-hairline bg-surface px-5 py-4 align-top group-hover:bg-surface-2"
                >
                  <Link
                    href={{ pathname: '/models/[slug]', params: { slug: row.modelSlug } }}
                    className="inline-flex min-h-10 items-center font-semibold text-text-primary underline decoration-transparent underline-offset-4 transition hover:text-brandHover hover:decoration-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {row.modelName}
                  </Link>
                  {row.generationUnavailable ? (
                    <span className="block text-xs font-normal text-text-secondary">{copy.scores.generationUnavailable}</span>
                  ) : null}
                  {row.launchReview ? (
                    <a href={`#review-${row.modelSlug}`} className="block text-xs font-medium text-brand underline underline-offset-2">
                      {launchCopy.label}
                    </a>
                  ) : row.review?.status === 'editorial-estimated' ? (
                    <a href={`#review-${row.modelSlug}`} className="block text-xs font-medium text-brand underline underline-offset-2">
                      {row.review.assigned ? launchCopy.label : reviewCopy.label}
                    </a>
                  ) : null}
                  {row.updatedAt ? (
                    <span className="block text-[11px] font-normal leading-5 text-text-muted">
                      {copy.scores.updated} · {formatDate(row.updatedAt, locale)}
                    </span>
                  ) : null}
                </th>
                <td className="px-4 py-4 align-top">
                  {row.overall == null ? (
                    <span className="text-text-muted">—</span>
                  ) : (
                    <span className="inline-flex min-w-12 justify-center rounded-full bg-brand px-2.5 py-1.5 text-sm font-bold tabular-nums text-on-brand shadow-sm">
                      {row.review?.status === 'editorial-estimated' && !row.review.assigned ? '≈' : ''}
                      {row.launchReview || row.review?.assigned ? formatBenchmarkLaunchScore(row.overall, locale) : row.overall.toFixed(1)}
                    </span>
                  )}
                </td>
                {copy.scoreLabels.map((metric) => (
                  <td key={metric.id} className="px-3 py-4 align-top">
                    {row.launchReview && metric.id === 'speedStability' && row.metrics.speedStability === null ? (
                      <div className="min-w-[118px] text-sm">
                        <a href={`#review-${row.modelSlug}`} className="font-medium text-brand underline underline-offset-2">{launchCopy.timing}</a>
                        <small className="block text-text-secondary">{launchCopy.reliability}</small>
                      </div>
                    ) : row.launchReview && metric.id === 'pricing' && row.metrics.pricing === null ? (
                      <Link href={{ pathname: '/models/[slug]', params: { slug: row.modelSlug }, hash: 'decision-pricing' }} className="text-sm font-medium text-brand underline underline-offset-2">
                        {launchCopy.pricing}
                      </Link>
                    ) : (
                      <ScoreValue value={row.metrics[metric.id as keyof BenchmarkScoreRow['metrics']]} estimated={row.review?.status === 'editorial-estimated'} locale={row.launchReview || row.review?.assigned ? locale : undefined} />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {isLaunchTable ? (
        <div className="space-y-4 border-t border-hairline px-5 py-4">
          {launchRows.map(({ modelSlug, modelName, launchReview: review }) => review && (
            <div role="note" key={modelSlug} id={`review-${modelSlug}`} data-score-review="launch-editorial" className="scroll-mt-[calc(var(--header-height)+76px)] text-sm leading-6 text-text-secondary">
              <h3 className="font-semibold text-text-primary">{modelName} · {launchCopy.label}</h3>
              <p className="mt-1">{review.summary[locale]}</p>
              <p className="mt-1">{review.criteria.speed_stability.notes[locale]}</p>
              <Link href={{ pathname: '/ai-video-engines/[slug]', params: { slug: review.comparisonSlugs[0] }, query: { order: modelSlug }, hash: 'scores' }} className="mt-2 inline-block font-medium text-brand underline underline-offset-2">
                {launchCopy.evidence}
              </Link>
            </div>
          ))}
        </div>
      ) : null}
      {estimatedRows.length ? (
        <div className="space-y-4 border-t border-hairline px-5 py-4">
          {estimatedRows.map((row) => (
            <div role="note" key={row.modelSlug} id={`review-${row.modelSlug}`} data-score-review="editorial-estimated" className="scroll-mt-[calc(var(--header-height)+76px)] text-sm leading-6 text-text-secondary">
              <h3 className="font-semibold text-text-primary">{row.modelName} · {row.review?.assigned ? launchCopy.label : reviewCopy.label}</h3>
              <p className="mt-1">{row.review?.disclosure[locale]}</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                {row.review?.sourceUrl === `https://maxvideoai.com/models/${row.modelSlug}#scorecard` ? (
                  <Link href={{ pathname: '/models/[slug]', params: { slug: row.modelSlug }, hash: 'scorecard' }} prefetch={false}
                    className="font-medium text-brand underline underline-offset-2">{reviewCopy.source}</Link>
                ) : row.review?.sourceUrl ? <a href={row.review.sourceUrl} target="_blank" rel="noreferrer noopener" className="font-medium text-brand underline underline-offset-2">{reviewCopy.source}</a> : null}
                <a href="#methodology" className="font-medium text-brand underline underline-offset-2">{reviewCopy.method}</a>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
