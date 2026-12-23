import { listFalEngines } from '@/config/falEngines';
import { listRuntimeModels, type RuntimeModelEntry } from '@/config/model-runtime';
import { supportsVideoGeneration } from '@/lib/models/catalog';
import { resolvePublishedOverall, type BenchmarkLabStaticData, type BenchmarkScore } from '@/server/benchmark-lab-data';
import type { PublicBenchmarkLatencySnapshot } from '@/server/benchmark-lab-metrics';
import type { BenchmarkScoreReview } from '@/lib/benchmark-score-review';
import { BENCHMARK_LAUNCH_REVIEWS, type BenchmarkLaunchReview } from '@/lib/benchmark-launch-reviews';
import { getPublicEvidenceUrl } from '@/lib/seo/public-evidence-url';

const METRIC_IDS = ['fidelity', 'visualQuality', 'motion', 'consistency', 'anatomy', 'textRendering', 'lipsyncQuality', 'sequencingQuality', 'controllability', 'speedStability', 'pricing'] as const;

export type BenchmarkScoreRow = {
  modelSlug: string;
  modelName: string;
  overall: number | null;
  review?: BenchmarkScoreReview | null;
  launchReview?: BenchmarkLaunchReview;
  updatedAt: string | null;
  generationUnavailable?: boolean;
  metrics: Record<(typeof METRIC_IDS)[number], number | null>;
};

export type BenchmarkSpecRow = {
  modelSlug: string;
  modelName: string;
  maxDuration: string;
  maxResolution: string;
  nativeDraft?: string;
  releaseDate: string;
  inputModes: Array<'textToVideo' | 'imageToVideo' | 'videoToVideo'>;
  audio: string;
  references: string;
  sourceKind: 'external' | 'route-contract' | 'none';
  sourceUrl: string | null;
  mechanicsUrl: string | null;
};

export type PublicBenchmarkMethodology = Pick<
  BenchmarkLabStaticData['methodology'],
  'version' | 'effectiveDate' | 'scoreScale' | 'overallFormula' | 'criteria' | 'promptPack' | 'limitations' | 'changelog'
>;

export type BenchmarkPageData = {
  scores: BenchmarkScoreRow[];
  launchScores: BenchmarkScoreRow[];
  specs: BenchmarkSpecRow[];
  methodology: PublicBenchmarkMethodology;
  latency: PublicBenchmarkLatencySnapshot;
};

function value(value: unknown): string {
  return value == null || String(value).trim() === '' ? '—' : String(value).trim();
}

function isSupported(value: unknown): boolean {
  return /^supported\b|^yes$|^true$/i.test(value == null ? '' : String(value).trim());
}

function sourceUrl(sources: string[] | undefined): string | null {
  const urls = (sources ?? []).flatMap(source => getPublicEvidenceUrl(source) ?? []);
  return urls.find((url) => !url.includes('maxvideoai.com')) ?? urls[0] ?? null;
}

function metricMap(score: BenchmarkScore): BenchmarkScoreRow['metrics'] {
  return Object.fromEntries(METRIC_IDS.map((id) => [id, typeof score[id] === 'number' ? score[id] : null])) as BenchmarkScoreRow['metrics'];
}

function publicLatencySnapshot(latency: PublicBenchmarkLatencySnapshot): PublicBenchmarkLatencySnapshot {
  return {
    status: latency.status,
    windowDays: latency.windowDays,
    asOf: latency.asOf,
    rows: latency.rows.map((row) => ({
      engineId: row.engineId,
      modelSlug: row.modelSlug,
      medianDurationMs: row.medianDurationMs,
      p90DurationMs: row.p90DurationMs,
      asOf: row.asOf,
    })),
  };
}

export function buildBenchmarkPageData(
  staticData: BenchmarkLabStaticData,
  latency: PublicBenchmarkLatencySnapshot,
  models: readonly RuntimeModelEntry[] = listRuntimeModels(),
): BenchmarkPageData {
  const publishedSlugs = new Set(models.filter((model) => model.publication.model.published).map((model) => model.slug));
  const engines = listFalEngines().filter((engine) => supportsVideoGeneration(engine) && publishedSlugs.has(engine.modelSlug));
  const engineBySlug = new Map(engines.map((engine) => [engine.modelSlug, engine]));
  const scores = staticData.scores.flatMap((score) => {
    const modelSlug = score.modelSlug ?? score.engineId;
    const engine = modelSlug ? engineBySlug.get(modelSlug) : null;
    if (!modelSlug || !engine) return [];
    return [{ modelSlug, modelName: engine.marketingName, generationUnavailable: engine.surfaces.app.enabled === false, overall: resolvePublishedOverall(score), review: score.review ?? null, updatedAt: score.last_updated ?? null, metrics: metricMap(score) }];
  }).sort((left, right) => (right.overall ?? -1) - (left.overall ?? -1) || left.modelName.localeCompare(right.modelName));

  const launchScores = BENCHMARK_LAUNCH_REVIEWS.flatMap((review): BenchmarkScoreRow[] => {
    const engine = engineBySlug.get(review.modelSlug);
    if (!engine) return [];
    const criteria = review.criteria;
    return [{
      modelSlug: review.modelSlug,
      modelName: engine.marketingName,
      overall: review.score,
      launchReview: review,
      updatedAt: review.criteriaReviewedAt,
      generationUnavailable: engine.surfaces.app.enabled === false,
      metrics: metricMap({
        fidelity: criteria.prompt_adherence.score,
        visualQuality: criteria.visual_quality.score,
        motion: criteria.motion_realism.score,
        consistency: criteria.temporal_consistency.score,
        anatomy: criteria.human_fidelity.score,
        textRendering: criteria.text_ui_legibility.score,
        lipsyncQuality: criteria.audio_lip_sync.score,
        sequencingQuality: criteria.multi_shot_sequencing.score,
        controllability: criteria.controllability.score,
        speedStability: criteria.speed_stability.score,
      }),
    }];
  });

  const specs = staticData.specs.flatMap((spec) => {
    const modelSlug = spec.modelSlug ?? spec.engineId;
    const engine = modelSlug ? engineBySlug.get(modelSlug) : null;
    // Factual specifications do not require a quality rating. Unreviewed models
    // must not inherit a sibling's score just to appear in the specifications.
    if (!modelSlug || !engine || !spec.keySpecs) return [];
    const inputModes = [
      isSupported(spec.keySpecs.textToVideo) ? 'textToVideo' : null,
      isSupported(spec.keySpecs.imageToVideo) ? 'imageToVideo' : null,
      isSupported(spec.keySpecs.videoToVideo) ? 'videoToVideo' : null,
    ].filter((entry): entry is 'textToVideo' | 'imageToVideo' | 'videoToVideo' => Boolean(entry));
    const routeContract = spec.provenance?.basis === 'maxvideoai-production-route-contract';
    const externalSourceUrl = sourceUrl(spec.sources);
    return [{
      modelSlug,
      modelName: engine.marketingName,
      maxDuration: value(spec.keySpecs.maxDuration),
      maxResolution: value(spec.keySpecs.maxResolution),
      ...(typeof spec.keySpecs.nativeDraft === 'string' ? { nativeDraft: spec.keySpecs.nativeDraft } : {}),
      releaseDate: value(spec.keySpecs.releaseDate),
      inputModes,
      audio: value(spec.keySpecs.nativeAudioGeneration ?? spec.keySpecs.audioOutput),
      references: value(spec.keySpecs.referenceImageStyle ?? spec.keySpecs.referenceVideo),
      sourceKind: (routeContract ? 'route-contract' : externalSourceUrl ? 'external' : 'none') as BenchmarkSpecRow['sourceKind'],
      sourceUrl: routeContract ? null : externalSourceUrl,
      mechanicsUrl: routeContract ? sourceUrl(spec.provenance?.mechanicsSources) : null,
    }];
  }).sort((left, right) => left.modelName.localeCompare(right.modelName));

  const methodology: PublicBenchmarkMethodology = {
    version: staticData.methodology.version,
    effectiveDate: staticData.methodology.effectiveDate,
    scoreScale: staticData.methodology.scoreScale,
    overallFormula: staticData.methodology.overallFormula,
    criteria: staticData.methodology.criteria,
    promptPack: staticData.methodology.promptPack,
    limitations: staticData.methodology.limitations,
    changelog: staticData.methodology.changelog,
  };

  return { scores, launchScores, specs, methodology, latency: publicLatencySnapshot(latency) };
}
