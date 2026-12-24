import type { AppLocale } from '@/i18n/locales';
import type { BenchmarkScoreReview } from '@/lib/benchmark-score-review';
import { galleryWatchPath } from '@/lib/examples/gallery-watch-path';
import type { CompareSpecRow } from './compare-page-spec-rows';
import type { CompareMetric, ComparisonTiming } from './compare-page-scorecard';
import type { ComparePricingDisplay } from './compare-page-types';
import { localizeSpecDetailValue } from './compare-page-spec-values';
import { comparePriceLines } from './compare-pricing-copy';
import { formatLaunchReviewScore, formatScoreDate, SCORE_TEXT, type ComparisonLaunchReview } from './compare-score-copy';
import { samePromptAnchor, samePromptClipFacts, samePromptExampleNote, samePromptText } from './compare-same-prompt-copy';
import type { SamePromptCase } from './compare-same-prompt-data';
import { describeCompareMetric, formatCompareScoreValue, labelCompareMetric, orderCompareMetrics } from '../_components/CompareScoreGrid';

export function publicComparisonUrl(path: string, anchor = 'scores'): string {
  const url = new URL(path, 'https://maxvideoai.com');
  return `https://maxvideoai.com${url.pathname}#${anchor}`;
}
const escapeCell = (value: string) => value.replaceAll('|', '\\|').replaceAll('\n', ' ');
export function buildComparisonExport(input: {
  locale: AppLocale; path: string; leftName: string; rightName: string;
  metrics: CompareMetric[]; specRows: CompareSpecRow[]; leftUpdated: string | null; rightUpdated: string | null;
  leftPricing: ComparePricingDisplay; rightPricing: ComparePricingDisplay; priceSnapshotAt: string;
  labels: { pending: string; supported: string; notSupported: string; na: string };
  sources: Array<{ name: string; urls: string[] }>; summary?: string;
  scoreReviews?: Array<{ name: string; review?: BenchmarkScoreReview | null }>;
  editorialReviews?: Array<Pick<ComparisonLaunchReview, 'date' | 'score'> & { modelName: string }>;
  editorialReviewNote?: string;
  samePromptCase?: SamePromptCase;
}): string {
  const { locale, leftName, rightName, labels, editorialReviews = [] } = input;
  const text = SCORE_TEXT[locale];
  const headings = {
    en: { scores: 'Editorial scores (0–10)', specs: 'Capabilities in MaxVideoAI', pricing: 'Estimated prices · USD', snapshot: 'Price snapshot generated', source: 'Capability sources', caveat: 'These are configuration limits, not a guarantee of output quality. Provider verification dates are not recorded here; consult the linked model documentation.', criterion: 'Criterion' },
    fr: { scores: 'Notes éditoriales (0–10)', specs: 'Capacités dans MaxVideoAI', pricing: 'Prix estimés · USD', snapshot: 'Relevé tarifaire généré', source: 'Sources des capacités', caveat: 'Ce sont des limites de configuration, pas une garantie de qualité. Les dates de vérification fournisseur ne sont pas consignées ici ; consultez les documentations liées.', criterion: 'Critère' },
    es: { scores: 'Notas editoriales (0–10)', specs: 'Capacidades en MaxVideoAI', pricing: 'Precios estimados · USD', snapshot: 'Instantánea de precios generada', source: 'Fuentes de capacidades', caveat: 'Son límites de configuración, no una garantía de calidad. Las fechas de verificación del proveedor no se registran aquí; consulta la documentación enlazada.', criterion: 'Criterio' },
  }[locale];
  const specCell = (value: string, lines?: string[], line?: string | null) => escapeCell([localizeSpecDetailValue(value, locale, labels), ...(lines ?? (line ? [line] : []))].join('; '));
  const metricCell = (value: number | null, estimated?: boolean, evidence?: string, timing?: ComparisonTiming, qualifier?: string) => {
    if (qualifier && value == null) return escapeCell(qualifier);
    if (timing && value == null) return escapeCell([`${timing.value} (${timing.label})`, evidence].filter(Boolean).join(' — '));
    const score = formatCompareScoreValue(value, evidence ? text.notEvaluated : labels.na, locale);
    return escapeCell(`${estimated && value != null ? '≈' : ''}${score}${evidence ? ` — ${evidence}` : ''}`);
  };
  const hasLaunchReviews = editorialReviews.length > 0;
  const example = input.samePromptCase;
  const datedScores = [
    input.leftUpdated && `${leftName}: ${input.leftUpdated}`,
    input.rightUpdated && `${rightName}: ${input.rightUpdated}`,
  ].filter(Boolean);
  const proof = samePromptText[locale];
  const note = example && samePromptExampleNote(example, locale);
  return [
    `# ${leftName} vs ${rightName}`, input.summary ?? '', publicComparisonUrl(input.path), '',
    ...(hasLaunchReviews ? [
      `## ${text.launchReviewLabel}`,
      ...editorialReviews.map(review => `${review.modelName} · ${formatLaunchReviewScore(review.score, locale)}/10 · ${formatScoreDate(review.date, locale, text.missingDate)}`),
      input.editorialReviewNote,
      '',
    ] : []),
    `## ${hasLaunchReviews ? text.benchmarkDetails : headings.scores}`, text.subtitle,
    input.scoreReviews?.some(({ review }) => review?.assigned) ? text.assignedFormula : hasLaunchReviews ? text.benchmarkFormula : text.formula,
    ...(hasLaunchReviews ? [text.launchCriteria] : []),
    ...(datedScores.length ? [`${text.updated}: ${datedScores.join(' · ')}.`] : []),
    ...(input.scoreReviews ?? []).flatMap(({ name, review }) => review ? [`${name}: ${review.disclosure[locale]}`, review.sourceUrl ?? ''] : []),
    `| ${headings.criterion} | ${leftName} | ${rightName} |`, '| --- | --- | --- |',
    ...orderCompareMetrics(input.metrics).map(metric => `| ${escapeCell(labelCompareMetric(metric, locale))} — ${escapeCell(describeCompareMetric(metric, locale))} | ${metricCell(metric.leftValue, metric.leftEstimated, metric.leftEvidence, metric.leftTiming, metric.leftQualifier)} | ${metricCell(metric.rightValue, metric.rightEstimated, metric.rightEvidence, metric.rightTiming, metric.rightQualifier)} |`),
    text.pricing, `${text.source} https://maxvideoai.com/benchmarks`, '',
    ...(example ? [
      `## ${proof.heading}`, proof.intro, publicComparisonUrl(input.path, samePromptAnchor(example.promptHash)), '',
      ...(note ? [`### ${note.title}`, note.observation, ''] : []),
      ...example.clips.flatMap(clip => [
        `### ${clip.model}`,
        samePromptClipFacts(clip, locale).join(' · '),
        clip.createdAt ? `${proof.generated} ${clip.createdAt.slice(0, 10)}` : '',
        `https://maxvideoai.com${galleryWatchPath(clip.id)}`,
      ]),
      '', `### ${proof.prompt}`, ...example.prompt.split('\n').map(line => `> ${line}`), '',
    ] : []),
    `## ${headings.specs}`,
    ...(!hasLaunchReviews && input.editorialReviewNote ? [input.editorialReviewNote, ''] : []),
    `| ${headings.criterion} | ${leftName} | ${rightName} |`, '| --- | --- | --- |',
    ...input.specRows.map(row => `| ${escapeCell(row.label)} | ${specCell(row.left, row.sublines, row.subline)} | ${specCell(row.right, row.rightSublines, row.rightSubline)} |`),
    headings.caveat, '', `## ${headings.pricing}`, `${headings.snapshot}: ${input.priceSnapshotAt}.`,
    ...[{ name: leftName, pricing: input.leftPricing }, { name: rightName, pricing: input.rightPricing }].flatMap(({ name, pricing }) => [`### ${name}`, ...comparePriceLines(pricing, locale).map(line => `- ${line}`)]),
    ...(input.sources.length > 0 ? ['', `## ${headings.source}`, ...input.sources.flatMap(source => [`### ${source.name}`, ...source.urls.map(url => `- ${url}`)])] : []),
    '', publicComparisonUrl(input.path),
  ].filter(line => line !== undefined).join('\n');
}
