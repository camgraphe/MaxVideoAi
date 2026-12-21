import type { AppLocale } from '@/i18n/locales';
import { buildCanonicalCompareSlug } from '@/lib/compare-hub/pairs';
import { BENCHMARK_LAUNCH_REVIEWS, formatBenchmarkLaunchScore, type BenchmarkLaunchReview } from '@/lib/benchmark-launch-reviews';

export type ComparisonLaunchReview = BenchmarkLaunchReview;

export function getComparisonLaunchReview(leftSlug: string, rightSlug: string, modelSlug?: string): ComparisonLaunchReview | undefined {
  const slug = buildCanonicalCompareSlug(leftSlug, rightSlug);
  const reviews = BENCHMARK_LAUNCH_REVIEWS.filter(review =>
    (review.modelSlug === leftSlug || review.modelSlug === rightSlug)
    && (modelSlug === undefined || review.modelSlug === modelSlug)
  );
  return reviews.find(review => review.comparisonSlugs.includes(slug)) ?? reviews[0];
}

export const formatLaunchReviewScore = formatBenchmarkLaunchScore;

const LAUNCH_CAPABILITIES = {
  en: { title: 'Key capabilities', scoreNote: 'These limits describe the available generation options. Settings depend on the selected mode.' },
  fr: { title: 'Capacités comparées', scoreNote: 'Ces plafonds décrivent les options de génération. Les réglages dépendent du mode choisi.' },
  es: { title: 'Capacidades principales', scoreNote: 'Estos límites describen las opciones de generación. Los ajustes dependen del modo elegido.' },
} as const;

export function getLaunchCapabilityScoreboard(locale: AppLocale) {
  return LAUNCH_CAPABILITIES[locale];
}

export function formatScoreDate(value: string | null, locale: AppLocale, missing: string): string {
  if (!value) return missing;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  const language = { en: 'en-US', fr: 'fr-FR', es: 'es-419' }[locale];
  return new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date);
}

export const SCORE_TEXT = {
  en: {
    launchReviewLabel: 'Launch editorial score',
    benchmarkDetails: 'Criteria and evidence',
    notEvaluated: 'Not evaluated',
    launchCriteria: 'The criterion scores reflect the editorial review of the launch clips. Overall launch scores use a separate assessment. The recorded times are from individual trials.',
    assignedFormula: 'An editorial score can differ from the average of the technical criteria. See the review below for the reasoning.',
    benchmarkFormula: 'The benchmark’s overall score averages prompt adherence, motion realism and temporal consistency.',
    subtitle: 'These are MaxVideoAI editorial assessments, not same-prompt test results. The dates below record score updates. MaxVideoAI sells access to the models it covers.',
    formula: 'The overall scores above average prompt adherence, motion realism and temporal consistency. Small differences are directional, not a verdict.',
    pricing: 'For cost, compare the current quotes and settings below. This comparison excludes the price/value rating in the broader methodology.',
    source: 'Source: MaxVideoAI benchmark methodology.',
    updated: 'Score records last updated',
    missingDate: 'date unavailable',
  },
  fr: {
    launchReviewLabel: 'Note éditoriale de lancement',
    benchmarkDetails: 'Critères et sources des notes',
    notEvaluated: 'Non évalué',
    launchCriteria: 'Les notes par critère s’appuient sur la revue éditoriale des films de lancement. La note globale de lancement est attribuée séparément. Les temps relevés correspondent à des essais individuels.',
    assignedFormula: 'Une note attribuée par la rédaction peut différer de la moyenne des critères techniques. Retrouvez sa justification ci-dessous.',
    benchmarkFormula: 'La note globale du référentiel combine le respect du prompt, le mouvement et la cohérence temporelle.',
    subtitle: 'Ces évaluations éditoriales MaxVideoAI ne sont pas les résultats d’un test avec le même prompt. Les dates indiquent la mise à jour des notes. MaxVideoAI commercialise l’accès aux modèles présentés.',
    formula: 'Les notes globales ci-dessus sont la moyenne du respect du prompt, du mouvement et de la cohérence temporelle. Un petit écart donne une tendance, pas un verdict.',
    pricing: 'Pour le coût, comparez les devis et leurs réglages ci-dessous. Ce comparatif exclut la note prix/valeur de la méthodologie générale.',
    source: 'Source : méthodologie MaxVideoAI.',
    updated: 'Dernière mise à jour des fiches de notes',
    missingDate: 'date indisponible',
  },
  es: {
    launchReviewLabel: 'Nota editorial de lanzamiento',
    benchmarkDetails: 'Criterios y fuentes de las notas',
    notEvaluated: 'Sin evaluar',
    launchCriteria: 'Las notas por criterio se basan en la revisión editorial de los videos de lanzamiento. La nota global de lanzamiento se asigna por separado. Los tiempos registrados corresponden a pruebas individuales.',
    assignedFormula: 'Una nota editorial puede diferir de la media de los criterios técnicos. Consulta la justificación más abajo.',
    benchmarkFormula: 'La nota global del baremo promedia la fidelidad al prompt, el movimiento y la coherencia temporal.',
    subtitle: 'Son evaluaciones editoriales de MaxVideoAI, no resultados obtenidos con el mismo prompt. Las fechas indican la actualización de las notas. MaxVideoAI comercializa acceso a los modelos que presenta.',
    formula: 'Las notas globales anteriores promedian fidelidad al prompt, movimiento y coherencia temporal. Una diferencia pequeña indica una tendencia, no un veredicto.',
    pricing: 'Para comparar costos, revisa las cotizaciones y los ajustes que aparecen más abajo. Estas calificaciones no incluyen la relación entre precio y calidad.',
    source: 'Fuente: metodología de MaxVideoAI.',
    updated: 'Última actualización de las fichas de notas',
    missingDate: 'fecha no disponible',
  },
} as const;
