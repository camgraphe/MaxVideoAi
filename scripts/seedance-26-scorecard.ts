import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import methodology from '../data/benchmarks/benchmark-methodology.v1.json';
import plan from '../docs/model-launch/seedance-2-6/score-plan.json';
import { computeBenchmarkOverall } from '../frontend/lib/benchmark-overall';
import { seedance26CustomerTariffs } from '../frontend/config/seedance-26-customer-tariffs';
import { getBytePlusVideoListRate } from '../frontend/server/byteplus-list-tariff';
import { seedanceOutputDimensions } from '../frontend/lib/seedance-output-dimensions';
import {
  BYTEPLUS_SEEDANCE_2_6_DEFAULT_MODEL_ID, BYTEPLUS_SEEDANCE_2_6_FLASH_DEFAULT_MODEL_ID,
} from '../frontend/src/server/video-providers/byteplus-modelark-constants';

const versions = {
  'seedance-2-6': BYTEPLUS_SEEDANCE_2_6_DEFAULT_MODEL_ID,
  'seedance-2-6-flash': BYTEPLUS_SEEDANCE_2_6_FLASH_DEFAULT_MODEL_ID,
};
export type Slug = keyof typeof versions;
export function isScoreSlug(value: string): value is Slug {
  return Object.hasOwn(versions, value);
}

export function digest(data: string | Buffer) {
  return createHash('sha256').update(data).digest('hex');
}

const { overallFormula, criteria, promptPack, scoreScale } = methodology;
const { mode, resolution, aspectRatio, durationSec, generateAudio } = plan.shots[0];
export const settings = { mode, resolution, aspectRatio, durationSec, generateAudio };
const fps = 24;
const billingInputType = 'no_video_input';

export function budget(engineId: Slug) {
  const tariffs = seedance26CustomerTariffs.filter(({ selector: s }) =>
    s.engineId === engineId && s.mode === mode && s.aspectRatio === aspectRatio && s.resolution === resolution &&
    s.durationSec === String(durationSec) && s.billingInputType === billingInputType);
  assert(tariffs.length === 1 && tariffs[0].price.kind === 'fixed', 'Missing unique fixed price');
  const customerCents = tariffs[0].price.customerCents;
  const { unitPriceUsdPer1kTokens, source } = getBytePlusVideoListRate({
    profile: engineId === 'seedance-2-6' ? 'seedance26' : 'seedance26Flash', resolution, billingInputType, generateAudio,
  });
  const dimensions = seedanceOutputDimensions(engineId, resolution, aspectRatio);
  assert(dimensions, 'Missing dimensions');
  const estimatedTokens = dimensions.width * dimensions.height * fps * durationSec / 1024;
  return {
    tariffId: tariffs[0].id, customerCents, estimatedTokens, unitPriceUsdPer1kTokens, source,
    estimatedListUsd: listCost(estimatedTokens, unitPriceUsdPer1kTokens),
    packCustomerCents: customerCents * plan.shots.length,
    packEstimatedListUsd: listCost(estimatedTokens * plan.shots.length, unitPriceUsdPer1kTokens),
  };
}
function listCost(tokens: number, usdPerThousand: number) {
  return Number((tokens * usdPerThousand / 1000).toFixed(8));
}

function protocol(modelSlug: Slug) {
  assert.equal(methodology.version, plan.methodologyVersion);
  assert.deepEqual(overallFormula, { method: 'arithmetic_mean', fields: ['fidelity', 'motion', 'consistency'], roundToDecimals: 1 });
  assert.deepEqual(criteria.filter(c => c.includedInOverall).map(c => c.id), overallFormula.fields);
  assert.equal(criteria.length, 11);
  assert.equal(promptPack.length, 8);
  assert.deepEqual(plan.shots.map(s => s.id), promptPack.map(p => p.id));
  assert.deepEqual(new Set(plan.shots.flatMap(s => s.criteria)), new Set(criteria.map(c => c.id)));
  for (const shot of plan.shots) {
    assert(/^[a-z-]+$/.test(shot.id) && Object.entries(settings).every(([k, v]) => shot[k as keyof typeof settings] === v));
  }
  return {
    version: plan.version, modelSlug, modelVersion: versions[modelSlug], promptPackVersion: methodology.version,
    planSha256: digest(JSON.stringify({ plan, promptPack, criteria, overallFormula, scoreScale })),
    settings, budget: budget(modelSlug), scoreScale, overallFormula,
  };
}

// A blank receipt never attests to any of the expected fields. Fill from the job and the original.
const blank = <T>(): T | null => null;
const legibilityException = {
  code: 'seedance_output_audio_blocked', refundedCount: 2, generateAudio: false,
} as const;
export function emptyReview(slug: Slug) {
  return {
    protocol: protocol(slug),
    evaluationDate: blank<string>(), evaluator: blank<string>(), reviewer: blank<string>(),
    verifiedReceipts: false, approvedForPublication: false,
    samples: plan.shots.map((shot, i) => ({
      id: shot.id, expectedPromptSha256: digest(promptPack[i].prompt), review: shot.review,
      receipt: {
        modelId: blank<string>(), promptSha256: blank<string>(), videoSha256: blank<string>(),
        submittedAt: blank<string>(), deliveredAt: blank<string>(), customerCents: blank<number>(),
        completionTokens: blank<number>(), retryCount: blank<number>(), failureCount: blank<number>(),
      },
      audioException: blank<typeof legibilityException>(),
      watchedOriginal: false, observedAtSec: blank<number>(), observation: blank<string>(),
    })),
    criteria: Object.fromEntries(criteria.map(c => [c.id, {
      definition: c.definition, sourceIds: plan.shots.filter(s => s.criteria.includes(c.id)).map(s => s.id),
      weight: c.includedInOverall ? '1/3' : '0', score: blank<number>(),
      confidence: blank<'low' | 'medium'>(), rationale: blank<string>(),
    }])),
  };
}

function checkShape(actual: unknown, template: unknown, at = 'review') {
  if (template === null || typeof template !== 'object') return;
  assert(actual && typeof actual === 'object' && Array.isArray(template) === Array.isArray(actual) &&
    isDeepStrictEqual(Object.keys(template).sort(), Object.keys(actual).sort()), at + ' invalid structure');
  for (const [k, child] of Object.entries(template)) checkShape(Reflect.get(actual, k), child, at + '.' + k);
}

function checkNote(note: unknown, id: string): asserts note is string {
  assert(typeof note === 'string' && note.trim().length >= 20 && note.length <= 800 &&
    !/https?:|@|[\\/<>\r\n]|[a-f0-9]{24}|(?:\b(?:todo|tbd|unknown|placeholder|pending|n\/a|inconnu)\b)/i.test(note),
    id + ' requires a concrete, non-sensitive observation');
}
function utc(value: unknown, id: string): number {
  assert(typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value.replace(/(?<!\.\d{3})Z$/, '.000Z'),
    id + ' requires a UTC timestamp');
  return Date.parse(value);
}
function count(value: unknown, label: string, minimum = 0): asserts value is number {
  assert(typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum, label + ' needs a verified count');
}

export type Original = { sha256: string; width: number; height: number; fps: number; durationSec: number; audio: boolean };
const allAudioCopy = {
  en: 'Editorial estimates from eight original 5-second text-to-video clips at 720p, with audio enabled. Dialogue and cuts were requested in the prompt. The total averages prompt adherence, motion and consistency. Delivery reflects this small sample only.',
  fr: 'Estimations éditoriales sur huit vidéos originales de 5 s générées à partir de texte, en 720p avec le son activé. Le prompt demandait le dialogue et les coupes. La moyenne porte sur le respect du prompt, le mouvement et la cohérence. Les délais concernent ce seul échantillon.',
  es: 'Estimaciones editoriales a partir de ocho vídeos originales de 5 s generados desde texto en 720p con audio activado. El prompt pedía diálogo y cortes. La media incluye fidelidad al prompt, movimiento y coherencia. Los tiempos de entrega solo reflejan esta muestra.',
};

const mixedAudioCopy = {
  en: 'Editorial estimates based on eight 5-second text-to-video clips at 720p. Seven have audio. We ran the text legibility test without audio after two audio rejections. Both failures count. The total averages prompt adherence, motion and consistency.',
  fr: 'Estimations éditoriales sur huit vidéos de 5 s en 720p, générées à partir de texte. Sept ont du son. Nous avons testé la lisibilité sans son après deux refus audio, tous deux comptabilisés. La moyenne porte sur le respect du prompt, le mouvement et la cohérence.',
  es: 'Estimaciones editoriales a partir de ocho vídeos de 5 s en 720p generados desde texto. Siete tienen audio. Probamos la legibilidad sin audio tras dos rechazos de sonido, ambos contabilizados. La media incluye fidelidad al prompt, movimiento y coherencia.',
};

export function assess(slug: Slug, input: unknown, readOriginal: (id: string) => Original) {
  const template = emptyReview(slug);
  checkShape(input, template);
  const review = input as typeof template;
  assert(isDeepStrictEqual(review.protocol, template.protocol), 'Wrong model, protocol, prompt pack or tariff');
  const { modelVersion, promptPackVersion, budget: costs } = template.protocol;
  const { evaluationDate, evaluator, reviewer } = review;
  assert(typeof evaluationDate === 'string' && /^\d{4}-\d\d-\d\d$/.test(evaluationDate) &&
    utc(evaluationDate + 'T00:00:00Z', 'evaluationDate') <= Date.now(), 'Invalid or future evaluationDate');
  assert(typeof evaluator === 'string' && typeof reviewer === 'string' &&
    [evaluator, reviewer].every(s => /^[a-z0-9_-]{2,32}$/i.test(s)), 'Evaluator and reviewer aliases required');
  const independentReviewCompleted = evaluator.toLowerCase() !== reviewer.toLowerCase();
  assert(review.verifiedReceipts === true && review.approvedForPublication === true, 'Explicit human approval required');
  const unique = new Set<string>();
  const samples = review.samples.map((sample, i) => {
    const expected = template.samples[i];
    const { id, receipt: r, observedAtSec, observation } = sample;
    assert(id === expected.id && sample.review === expected.review && sample.expectedPromptSha256 === expected.expectedPromptSha256 &&
      r.modelId === modelVersion && r.promptSha256 === expected.expectedPromptSha256, expected.id + ' model or prompt mismatch');
    assert(sample.watchedOriginal === true && typeof observedAtSec === 'number' && observedAtSec >= 0 &&
      observedAtSec < durationSec, id + ' requires original review and timecode');
    checkNote(observation, id);
    assert(!unique.has(observation.trim()), id + ' requires an individual observation');
    unique.add(observation.trim());
    const start = utc(r.submittedAt, id);
    const end = utc(r.deliveredAt, id);
    assert(start >= Date.parse(costs.source.checkedAt) && start < end && end <= Date.now() &&
      new Date(end).toISOString().slice(0, 10) <= evaluationDate, id + ' delivery outside evaluation window');
    assert(r.customerCents === costs.customerCents, id + ' quote differs from the fixed tariff');
    count(r.retryCount, id + ' retries');
    count(r.failureCount, id + ' failures');
    assert(r.failureCount <= r.retryCount, id + ' failed attempts must be counted before the first delivery');
    count(r.completionTokens, id + ' usage', 1);
    const exception = sample.audioException;
    if (exception !== null) {
      assert(slug === 'seedance-2-6' && id === 'product-text' && isDeepStrictEqual(exception, legibilityException)
        && r.failureCount === exception.refundedCount && r.retryCount === r.failureCount,
      id + ' requires both refunded audio rejections for the legibility-only exception');
    }
    const audio = exception === null;
    const file = readOriginal(id);
    assert(/^[a-f0-9]{64}$/.test(file.sha256) && file.sha256 === r.videoSha256 && !unique.has(file.sha256),
      id + ' duplicate or wrong original');
    unique.add(file.sha256);
    assert(file.width === 1280 && file.height === 720 && file.fps === fps && Math.abs(file.durationSec - durationSec) < 0.1 &&
      file.audio === audio, id + ' expected a 5s 720p24 original with the documented audio setting');
    return {
      id, ...settings, generateAudio: audio, ...(exception ? { audioException: legibilityException } : {}),
      sha256: file.sha256, promptSha256: r.promptSha256, observedAtSec,
      deliverySec: (end - start) / 1000, retryCount: r.retryCount, failureCount: r.failureCount,
      previewCents: r.customerCents, completionTokens: r.completionTokens,
      estimatedListUsd: listCost(r.completionTokens, costs.unitPriceUsdPer1kTokens),
    };
  });

  const mixed = samples.some(sample => !sample.generateAudio);
  const publicCopy = mixed ? mixedAudioCopy : allAudioCopy;
  const runMetadata = {
    evaluationDate, modelVersion, promptPackVersion, sampleSize: samples.length, resolution, aspectRatio,
    duration: durationSec, mode, controls: { fps, generateAudio: mixed ? 'mixed' : generateAudio },
    retryCount: samples.reduce((n, sample) => n + sample.retryCount, 0),
    failureCount: samples.reduce((n, sample) => n + sample.failureCount, 0),
  };
  // The evaluator aliases belong only in the private review.
  assert.deepEqual(Object.keys({ ...runMetadata, evaluator, reviewer }).sort(), [...methodology.requiredRunMetadata].sort());
  const criterionAssessments = Object.fromEntries(criteria.map(({ id }) => {
    const { score, confidence, rationale, ...metadata } = review.criteria[id];
    const { sourceIds, weight, definition } = template.criteria[id];
    assert(isDeepStrictEqual(metadata, { sourceIds, weight, definition }), id + ' evidence or weights changed');
    assert(typeof score === 'number' && score > scoreScale.minimum && score <= scoreScale.maximum &&
      Number.isInteger(score * 10), id + ' requires a reviewed score to at most one decimal');
    assert(confidence === 'low' || (confidence === 'medium' && sourceIds.length > 1 && id !== 'speedStability'),
      id + ' confidence exceeds evidence');
    checkNote(rationale, id);
    assert(!unique.has(rationale.trim()), id + ' requires its own rationale');
    unique.add(rationale.trim());
    return [id, { score, confidence, rationale, sourceIds, weight }];
  }));
  const scores = Object.fromEntries(criteria.map(({ id }) => [id, criterionAssessments[id].score]));
  const overall = computeBenchmarkOverall(scores);
  assert(overall !== null);
  const reviewStatus = 'editorial-estimated';
  const evidenceFile = slug + '-evidence.v1.json';
  const row = {
    modelSlug: slug, ...scores, last_updated: evaluationDate, reviewStatus, evidenceFile, reviewNote: publicCopy.en,
    reviewConfidence: Object.fromEntries(criteria.map(({ id }) => [id, criterionAssessments[id].confidence])),
  };
  const evidence = {
    version: '1.0.0', modelSlug: slug, modelVersion, reviewedAt: evaluationDate, reviewStatus,
    methodologyFile: 'benchmark-methodology.v1.json', scoreFile: 'engine-scores.v1.json',
    editorialReview: {
      basis: 'Reviewed owned originals, first successful deliveries and matching quotes.',
      ownedCompletedSamples: samples.length, ownedQualityScoredSamples: samples.length, controlledBenchmark: false,
      independentReviewCompleted, overallFields: overallFormula.fields, overall, technicalMean: overall,
      runMetadata, planSha256: template.protocol.planSha256, samples, budget: costs,
    },
    sources: samples.map(({ id, sha256 }) => ({ id, kind: 'original-and-job-receipt', sha256 })),
    criterionAssessments, publicCopy,
  };
  return { row, evidence };
}
