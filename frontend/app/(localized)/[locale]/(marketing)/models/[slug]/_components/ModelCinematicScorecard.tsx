import type { AppLocale } from '@/i18n/locales';
import { Link } from '@/i18n/navigation';
import { getBenchmarkScoreReviewCopy } from '@/lib/benchmark-score-review';
import { getBenchmarkLaunchReviewCopy } from '@/lib/benchmark-launch-reviews';
import { resolvePublishedOverall, loadBenchmarkLabStaticData } from '@/server/benchmark-lab-data';
import { getBenchmarkCopy } from '../../../benchmarks/_lib/benchmark-copy';
import type { ModelCinematicContent } from '../_lib/model-page-cinematic-content';
import { CinematicArrow } from './ModelCinematicMarks';

type Props = {
  slug: string;
  locale: AppLocale;
  copy: NonNullable<ModelCinematicContent['scorecard']>;
};

export async function ModelCinematicScorecard({ slug, locale, copy }: Props) {
  const { scores, methodology } = await loadBenchmarkLabStaticData();
  const score = scores.find(item => item.modelSlug === slug);
  if (!score?.review) return null;
  const overall = resolvePublishedOverall(score);
  if (overall === null) return null;
  const labels = getBenchmarkCopy(locale).methodology.criteria;
  const review = score.review.assigned ? getBenchmarkLaunchReviewCopy(locale) : getBenchmarkScoreReviewCopy(locale);
  const number = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  return (
    <section id="scorecard" aria-labelledby="scorecard-title" data-score-review={score.review.status}
      className="cinema-scorecard mt-10 border-t border-current/15 pt-8">
      <div className="grid gap-6 lg:grid-cols-[.9fr_1.1fr] lg:gap-10">
        <div>
          <p className="cinema-eyebrow">{review.label} · MaxVideoAI</p>
          <h3 id="scorecard-title" className="text-2xl font-semibold">
            {copy.title} <span className="whitespace-nowrap tabular-nums">{score.review.assigned ? '' : '≈ '}{number.format(overall)}/10</span>
          </h3>
          <p className="text-sm">{copy.observations}</p>
          <p className="text-sm">{score.review.disclosure[locale]}</p>
          <Link href={{ pathname: '/benchmarks', hash: `score-${slug}` }} prefetch={false}
            className="cinema-source-link mt-4">{copy.rankingLabel}<CinematicArrow /></Link>
        </div>
        <dl className="grid content-start gap-x-6 text-sm sm:grid-cols-2">
          {methodology.criteria.map(({ id }) => {
            const value = score[id];
            if (typeof value !== 'number') return null;
            return (
              <div key={id} className="relative flex items-baseline justify-between gap-3 border-b border-current/15 py-2.5">
                <dt>{labels[id].label}</dt>
                <dd className="font-semibold tabular-nums">{number.format(value)}
                  <span aria-hidden="true" className="absolute bottom-0 left-0 h-0.5 bg-current opacity-50" style={{ width: `${value * 10}%` }} />
                </dd>
              </div>
            );
          })}
        </dl>
      </div>
      <ul className="mt-5 grid gap-4 text-sm leading-6 sm:grid-cols-2">
        {copy.citations.map(item => (
          <li key={item.href}>
            <a className="font-medium" href={item.href} target="_blank" rel="noopener noreferrer">{item.label}</a>
            {' '}{item.finding}
          </li>
        ))}
      </ul>
    </section>
  );
}
