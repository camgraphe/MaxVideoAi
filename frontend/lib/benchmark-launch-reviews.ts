import compareConfig from '@/config/compare-config.json';
import type { AppLocale } from '@/i18n/locales';

export const BENCHMARK_LAUNCH_REVIEWS = compareConfig.comparisonLaunchReviews;
export type BenchmarkLaunchReview = (typeof BENCHMARK_LAUNCH_REVIEWS)[number];
export type BenchmarkLaunchScoreDisplay = Partial<Record<string, { value: string; label: string }>>;

export function getBenchmarkLaunchReview(modelSlug: string): BenchmarkLaunchReview | undefined {
  return BENCHMARK_LAUNCH_REVIEWS.find(review => review.modelSlug === modelSlug);
}

export function formatBenchmarkLaunchScore(score: number, locale: AppLocale): string {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(score);
}

const COPY = {
  en: {
    label: 'Launch editorial score',
    section: 'Launch editorial reviews',
    method: 'These overall scores are editorial launch assessments. The criterion scores reflect the reviewed clips.',
    evidence: 'Criteria and evidence',
    timing: 'Trial timings',
    reliability: 'Reliability ungraded',
    pricing: 'See current pricing',
  },
  fr: {
    label: 'Note éditoriale de lancement',
    section: 'Évaluations éditoriales de lancement',
    method: 'La note globale est attribuée lors de la revue de lancement. Les notes par critère s’appuient sur les films examinés.',
    evidence: 'Critères et sources',
    timing: 'Temps des essais',
    reliability: 'Fiabilité à mesurer',
    pricing: 'Voir les tarifs actuels',
  },
  es: {
    label: 'Nota editorial de lanzamiento',
    section: 'Evaluaciones editoriales de lanzamiento',
    method: 'La nota global se asigna durante la revisión de lanzamiento. Las notas por criterio se basan en los vídeos examinados.',
    evidence: 'Criterios y fuentes',
    timing: 'Tiempos de las pruebas',
    reliability: 'Fiabilidad por medir',
    pricing: 'Ver precios actuales',
  },
} as const;

export function getBenchmarkLaunchReviewCopy(locale: AppLocale) {
  return COPY[locale];
}

export function getBenchmarkLaunchScoreDisplay(locale: AppLocale): BenchmarkLaunchScoreDisplay {
  const { label } = getBenchmarkLaunchReviewCopy(locale);
  return Object.fromEntries(BENCHMARK_LAUNCH_REVIEWS.map(({ modelSlug, score }) => [
    modelSlug, { value: formatBenchmarkLaunchScore(score, locale), label },
  ]));
}
