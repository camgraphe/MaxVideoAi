import compareConfig from '@/config/compare-config.json';
import type { AppLocale } from '@/i18n/locales';
import { buildCanonicalCompareSlug } from '@/lib/compare-hub/pairs';

export type ComparisonLaunchReview = typeof compareConfig.comparisonLaunchReviews[number];

export function getComparisonLaunchReview(leftSlug: string, rightSlug: string, modelSlug?: string): ComparisonLaunchReview | undefined {
  const slug = buildCanonicalCompareSlug(leftSlug, rightSlug);
  return compareConfig.comparisonLaunchReviews.find(review =>
    review.comparisonSlugs.includes(slug) && (review.modelSlug === leftSlug || review.modelSlug === rightSlug)
      && (modelSlug === undefined || review.modelSlug === modelSlug)
  );
}

export function formatLaunchReviewScore(score: number, locale: AppLocale): string {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(score);
}

export function formatScoreDate(value: string | null, locale: AppLocale, missing: string): string {
  if (!value) return missing;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  const language = { en: 'en-US', fr: 'fr-FR', es: 'es-ES' }[locale];
  return new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date);
}

export const SCORE_TEXT = {
  en: {
    launchReviewLabel: 'Launch editorial score',
    benchmarkDetails: 'Criteria and evidence',
    notEvaluated: 'Not evaluated',
    launchCriteria: 'Scores marked ≈ are editorial judgments from reviewed launch clips. The overall launch scores are separate. The time figures are those reported by Fal for the cited trials.',
    launchEvidence: 'Reviewed examples',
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
    launchCriteria: 'Les notes précédées de ≈ sont des appréciations éditoriales fondées sur les films de lancement examinés. Les notes globales de lancement sont distinctes. Les temps proviennent des essais cités et sont déclarés par Fal.',
    launchEvidence: 'Exemples examinés',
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
    launchCriteria: 'Las notas precedidas por ≈ son valoraciones editoriales de las piezas de lanzamiento revisadas. Las notas globales de lanzamiento se emiten por separado. Los tiempos son los que Fal declaró en los ensayos citados.',
    launchEvidence: 'Ejemplos revisados',
    benchmarkFormula: 'La nota global del baremo promedia la fidelidad al prompt, el movimiento y la coherencia temporal.',
    subtitle: 'Son evaluaciones editoriales de MaxVideoAI, no resultados obtenidos con el mismo prompt. Las fechas indican la actualización de las notas. MaxVideoAI comercializa acceso a los modelos que presenta.',
    formula: 'Las notas globales anteriores promedian fidelidad al prompt, movimiento y coherencia temporal. Una diferencia pequeña indica una tendencia, no un veredicto.',
    pricing: 'Para comparar costes, consulta los presupuestos actuales y sus ajustes abajo. Esta comparación excluye la nota precio/valor de la metodología general.',
    source: 'Fuente: metodología de MaxVideoAI.',
    updated: 'Última actualización de las fichas de notas',
    missingDate: 'fecha no disponible',
  },
} as const;
