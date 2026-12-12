import Image from 'next/image';
import { ArrowDownRight } from 'lucide-react';
import type { ResolvedEditorialProfile } from '@/lib/editorial/profile';
import type { AppLocale } from '@/i18n/locales';
import { modelCover } from '@/components/marketing/model-cover';
import { formatBenchmarkLaunchScore, getBenchmarkLaunchReviewCopy } from '@/lib/benchmark-launch-reviews';
import { getBenchmarkScoreReviewCopy } from '@/lib/benchmark-score-review';
import type { BenchmarkCopy } from '../_lib/benchmark-copy';
import type { BenchmarkPageData, BenchmarkScoreRow } from '../_lib/benchmark-page-data';
import { BenchmarkEditorialOwnership } from './BenchmarkEditorialOwnership';

const intro = {
  en: {
    title: 'AI video model benchmarks',
    body: 'Which model follows your prompt, keeps a face consistent or makes motion look natural? Explore our editorial scores, check the specs and see how long generations took.',
    label: 'Selected scorecards',
    scale: 'MaxVideoAI editorial scores out of 10',
  },
  fr: {
    title: 'Comparatif des modèles de vidéo IA',
    body: 'Quel modèle suit vos consignes, garde le même visage ou restitue un mouvement naturel ? Comparez nos notes, les caractéristiques et les temps de génération observés.',
    label: 'Sélection de fiches',
    scale: 'Notes de la rédaction MaxVideoAI sur 10',
  },
  es: {
    title: 'Comparativa de modelos de video con IA',
    body: '¿Qué modelo sigue tus indicaciones, mantiene los rasgos de un rostro o logra movimientos naturales? Compara nuestras calificaciones, las funciones y los tiempos de generación observados.',
    label: 'Fichas destacadas',
    scale: 'Calificaciones editoriales de MaxVideoAI sobre 10',
  },
};

function preview(row: BenchmarkScoreRow, locale: AppLocale) {
  const src = modelCover(row.modelSlug);
  if (!src || row.generationUnavailable || row.overall == null) return null;
  const launch = Boolean(row.launchReview || row.review?.assigned);
  const estimated = row.review?.status === 'editorial-estimated' && !launch;
  const note = launch ? getBenchmarkLaunchReviewCopy(locale).label : estimated ? getBenchmarkScoreReviewCopy(locale).label : null;
  return { src, name: row.modelName, slug: row.modelSlug, note, score: (estimated ? '≈' : '') + formatBenchmarkLaunchScore(row.overall, locale) };
}

export function BenchmarkOpening({ locale, copy, data, editorialProfile }: {
  locale: AppLocale; copy: BenchmarkCopy; data: BenchmarkPageData; editorialProfile: ResolvedEditorialProfile;
}) {
  const text = intro[locale];
  const rows = [...data.launchScores, ...data.scores];
  const selection = ['magi-2', 'seedance-2-5', 'happywan', 'kling-v4', 'wan-3'].flatMap(slug => {
    const row = rows.find(entry => entry.modelSlug === slug);
    const card = row && preview(row, locale);
    return card ? [card] : [];
  }).slice(0, 3);
  return (
    <header className="lab-opening">
      <div className="container-page">
        <div className="lab-intro">
          <div>
            <p className="lab-byline">{copy.hero.eyebrow}</p>
            <h1>{text.title}</h1>
            <p>{text.body}</p>
          </div>
          {selection.length > 0 && (
            <nav aria-label={text.label}>
              <ul>
                {selection.map(card => (
                  <li key={card.slug}>
                    <a href={`#score-${card.slug}`}>
                      <div>
                        <Image src={card.src} fill alt="" aria-hidden="true" sizes="(min-width:1280px) 202px, (min-width:851px) 16vw, 31vw" />
                        <ArrowDownRight aria-hidden size={19} />
                        <span>{card.score}<small>/10</small></span>
                      </div>
                      <strong>{card.name}</strong>
                      {card.note && <small>{card.note}</small>}
                    </a>
                  </li>
                ))}
              </ul>
              <p>{text.scale}</p>
            </nav>
          )}
        </div>
        <BenchmarkEditorialOwnership copy={copy} locale={locale} methodology={data.methodology} profile={editorialProfile} />
      </div>
    </header>
  );
}
