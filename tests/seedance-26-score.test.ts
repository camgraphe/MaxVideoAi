import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { appendScore, canPublish, inspectOriginal } from '../scripts/seedance-26-score';
import { assess, budget, digest, emptyReview, type Slug } from '../scripts/seedance-26-scorecard';
import methodology from '../data/benchmarks/benchmark-methodology.v1.json' with { type: 'json' };
import plan from '../docs/model-launch/seedance-2-6/score-plan.json' with { type: 'json' };
import { listRuntimeModels } from '../frontend/config/model-runtime';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import { buildComparisonMetrics } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-scorecard';
import { computeBenchmarkOverall, resolvePublishedOverall } from '../frontend/lib/benchmark-overall';
import { loadBenchmarkLabStaticData } from '../frontend/server/benchmark-lab-data';
import { loadAppEngineScoreMap, loadAppEngineScoreReviewMap } from '../frontend/src/server/engine-scores';
import { buildBenchmarkPageData } from '../frontend/app/(localized)/[locale]/(marketing)/benchmarks/_lib/benchmark-page-data';
import { loadHubEngineScoreData } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/_lib/ai-video-engines-scores';
import { loadEngineScores } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-data-loaders';
import { computeOverall as compareOverall } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-score-utils';
import { computeOverall as catalogOverall, loadEngineScores as loadCatalog } from '../frontend/app/(localized)/[locale]/(marketing)/models/_lib/models-catalog-utils';
import { buildModelPageSpecProjection } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-spec-projection';
import { buildCinematicSpecRows, buildCinematicSpecExports } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-specs';

const slugs = ['seedance-2-6', 'seedance-2-6-flash'] as const;
const index = 'data/benchmarks/engine-scores.v1.json';
const raw = readFileSync(index, 'utf8');

test('both review templates start empty, using the official prompts, weights, exact version and tariff', () => {
  assert.deepEqual(plan.shots.map(s => s.id), methodology.promptPack.map(p => p.id));
  assert.deepEqual(plan.shots.filter(s => s.experimental).map(s => s.id), ['dialogue-lipsync', 'three-shot-sequence']);
  assert.deepEqual(slugs.map(s => budget(s).packCustomerCents), [2024, 656]);
  assert.deepEqual(slugs.map(s => budget(s).packEstimatedListUsd), [10.1088, 4.0608]);
  for (const slug of slugs) {
    const draft = emptyReview(slug);
    assert.equal(draft.protocol.modelVersion, 'dreamina-' + slug + '-261215');
    assert.equal(draft.protocol.budget.estimatedTokens, 108000);
    assert.deepEqual(draft.protocol.settings, { mode: 't2v', resolution: '720p', aspectRatio: '16:9', durationSec: 5, generateAudio: true });
    assert.equal(draft.approvedForPublication, false);
    assert.deepEqual(draft.samples.map(s => s.expectedPromptSha256), methodology.promptPack.map(p => digest(p.prompt)));
    assert(draft.samples.every(s => !s.watchedOriginal && !s.observation && Object.values(s.receipt).every(v => v === null)));
    assert.deepEqual(Object.keys(draft.criteria), methodology.criteria.map(c => c.id));
    for (const { id, includedInOverall } of methodology.criteria) {
      const field = draft.criteria[id];
      assert.equal(field.score, null);
      assert.equal(field.confidence, null);
      assert.equal(field.weight, includedInOverall ? '1/3' : '0');
      assert(field.sourceIds.length);
    }
    assert.throws(() => assess(slug, draft, () => assert.fail('Blank draft must not read media')));
  }
});

// All simulated receipts, marks and original metadata stay in this process or its disposable directory.
function media(slug: Slug, id: string) {
  return { sha256: digest('unit-test/' + slug + '/' + id), width: 1280, height: 720, fps: 24, durationSec: 5, audio: true };
}
function simulation(slug: Slug) {
  const review = emptyReview(slug);
  Object.assign(review, { evaluationDate: '2026-12-18', evaluator: 'fixture-A', reviewer: 'fixture-B',
    verifiedReceipts: true, approvedForPublication: true });
  for (const sample of review.samples) {
    sample.watchedOriginal = true;
    sample.observedAtSec = 1;
    sample.observation = 'Private synthetic observation for ' + sample.id;
    sample.receipt = {
      modelId: review.protocol.modelVersion, promptSha256: sample.expectedPromptSha256, videoSha256: media(slug, sample.id).sha256,
      submittedAt: '2026-12-18T00:00:00Z', deliveredAt: '2026-12-18T00:01:00.000Z',
      customerCents: review.protocol.budget.customerCents, completionTokens: 108000, retryCount: 0, failureCount: 0,
    };
  }
  for (const [i, id] of Object.keys(review.criteria).entries()) {
    const field = review.criteria[id];
    field.score = (slug === slugs[0] ? 1 : 3) + i / 10;
    field.confidence = 'low';
    field.rationale = 'Synthetic criterion for unit tests only ' + id;
  }
  return review;
}

test('invalid, unobserved, duplicated, off-contract and incomplete samples cannot enter the index', () => {
  const slug = slugs[0];
  const draft = simulation(slug);
  const check = (edit: (r: typeof draft) => void) => {
    const input = structuredClone(draft);
    edit(input);
    assert.throws(() => assess(slug, input, id => media(slug, id)));
  };
  check(r => { r.reviewer = ''; });
  const self = { ...draft, reviewer: draft.evaluator };
  assert.equal(assess(slug, self, id => media(slug, id)).evidence.editorialReview.independentReviewCompleted, false);
  assert.equal(assess(slug, draft, id => media(slug, id)).evidence.editorialReview.independentReviewCompleted, true);
  check(r => { r.verifiedReceipts = false; });
  check(r => { r.approvedForPublication = false; });
  check(r => { r.evaluationDate = '2026-12-17'; });
  check(r => { r.protocol.budget.customerCents = 1; });
  check(r => { r.samples.pop(); });
  check(r => { r.samples[0].receipt.modelId = emptyReview(slugs[1]).protocol.modelVersion; });
  check(r => { r.samples[0].receipt.promptSha256 = r.samples[1].receipt.promptSha256; });
  check(r => { r.samples[0].receipt.videoSha256 = r.samples[1].receipt.videoSha256; });
  check(r => { r.samples[0].receipt.failureCount = null; });
  check(r => { r.samples[0].receipt.failureCount = 1; });
  check(r => { r.samples[0].receipt.completionTokens = 0; });
  check(r => { r.samples[0].receipt.customerCents = 1; });
  check(r => { r.samples[0].receipt.deliveredAt = r.samples[0].receipt.submittedAt; });
  check(r => { r.samples[7].observation = null; });
  check(r => { r.samples[7].observedAtSec = 6; });
  check(r => { r.samples[7].watchedOriginal = false; });
  check(r => { r.criteria.sequencingQuality.confidence = 'medium'; });
  check(r => { r.criteria.textRendering.sourceIds = []; });
  check(r => { r.criteria.speedStability.rationale = 'https://example.invalid/?token=test'; });
  check(r => { r.criteria.pricing.weight = '1/3'; });
  check(r => { Object.assign(r, { editorialOverall: 10 }); });
  for (const score of [null, 0, 8.16, 11]) check(r => { r.criteria.fidelity.score = score; });
  for (const bad of [{ audio: false }, { width: 1920 }, { durationSec: 4 }, { fps: 30 }]) {
    assert.throws(() => assess(slug, draft, id => ({ ...media(slug, id), ...bad })));
  }
  const duplicate = structuredClone(draft);
  duplicate.samples[1].receipt.videoSha256 = duplicate.samples[0].receipt.videoSha256;
  assert.throws(() => assess(slug, duplicate, () => media(slug, draft.samples[0].id)), /duplicate/);
});

test('only a documented, refunded output-audio rejection can explain a silent standard legibility sample', () => {
  const slug = slugs[0];
  const draft = simulation(slug);
  const silence = (id: string) => ({ ...media(slug, id), audio: id !== 'product-text' });
  assert.throws(() => assess(slug, draft, silence));
  const product = draft.samples.find(item => item.id === 'product-text')!;
  const rollback = {
    code: 'seedance_output_audio_blocked', refundedCount: 2, generateAudio: false,
  } as const;
  product.audioException = rollback;
  assert.throws(() => assess(slug, draft, silence));
  product.receipt.failureCount = 2;
  product.receipt.retryCount = 2;
  const { evidence, row } = assess(slug, draft, silence);
  const reviewed = evidence.editorialReview;
  assert.deepEqual(reviewed.samples.filter(item => !item.generateAudio).map(item => item.id), ['product-text']);
  assert.equal(reviewed.runMetadata.failureCount, 2);
  assert.equal(reviewed.runMetadata.retryCount, 2);
  assert.equal(reviewed.runMetadata.controls.generateAudio, 'mixed');
  assert.match(row.reviewNote, /without audio/i);
  assert.match(evidence.publicCopy.fr, /sans son/i);
  assert.match(evidence.publicCopy.es, /sin audio/i);
  assert.throws(() => assess(slug, draft, id => media(slug, id)));
  assert.throws(() => assess(slug, draft, id => ({ ...silence(id), audio: false })));
  const dialogue = draft.samples.find(item => item.id === 'dialogue-lipsync')!;
  dialogue.audioException = rollback;
  dialogue.receipt.failureCount = 2;
  dialogue.receipt.retryCount = 2;
  assert.throws(() => assess(slug, draft, id => ({ ...silence(id), audio: silence(id).audio && id !== dialogue.id })));
  const flash = simulation(slugs[1]);
  const flashProduct = flash.samples.find(item => item.id === 'product-text')!;
  flashProduct.audioException = rollback;
  flashProduct.receipt.failureCount = 2;
  flashProduct.receipt.retryCount = 2;
  assert.throws(() => assess(slugs[1], flash, id => ({ ...media(slugs[1], id), audio: id !== 'product-text' })));
});

test('original inspection reads the video stream and audio track, refusing screenshots', t => {
  if (['ffmpeg', 'ffprobe'].some(binary => spawnSync(binary, ['-version']).error)) {
    t.skip('No local media tools installed');
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), 'seedance-26-media-'));
  try {
    const file = join(dir, 'fixture.mp4');
    execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'color=black:s=1280x720:r=24',
      '-f', 'lavfi', '-i', 'anullsrc', '-t', '5', '-c:v', 'mpeg4', '-c:a', 'aac', file]);
    assert.deepEqual(inspectOriginal(file), { ...media(slugs[0], 'fixture'), sha256: digest(readFileSync(file)) });
    writeFileSync(file, 'Screenshot of a prompt');
    assert.throws(() => inspectOriginal(file));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('application requires publication of the exact variant across registry and runtime', () => {
  const slug = slugs[1];
  const enabled = { published: true };
  const make = (app: typeof enabled) => ({ models: [{ id: slug, slug, publication: { app, model: enabled, pricing: enabled } }] });
  const published = make(enabled);
  const hidden = make({ published: false });
  assert(canPublish(slug, published, published));
  assert(!canPublish(slug, hidden, published));
  assert(!canPublish(slug, published, hidden));
  assert(!canPublish(slugs[0], published, published));
});

test('both projected reviews reach the five production readers without writing any actual scores', async () => {
  const base = process.cwd();
  const temp = mkdtempSync(join(tmpdir(), 'seedance-26-readers-'));
  const dir = join(temp, 'data/benchmarks');
  try {
    mkdirSync(dir, { recursive: true });
    for (const name of ['benchmark-methodology.v1.json', 'engine-key-specs.v1.json']) {
      copyFileSync(join('data/benchmarks', name), join(dir, name));
    }
    const original = JSON.parse(raw);
    const previous = original.scores.filter((r: { modelSlug: Slug }) => !slugs.includes(r.modelSlug));
    let input = previous.length === original.scores.length ? raw : JSON.stringify({ ...original, scores: previous }, null, 2);
    const expected = slugs.map(slug => {
      const projection = assess(slug, simulation(slug), id => media(slug, id));
      const { row, evidence } = projection;
      assert(!('editorialOverall' in row));
      assert.equal(Object.keys(evidence.criterionAssessments).length, 11);
      assert.equal(evidence.editorialReview.runMetadata.sampleSize, 8);
      assert.deepEqual(Object.keys(evidence.editorialReview.runMetadata).sort(),
        methodology.requiredRunMetadata.filter(key => !['evaluator', 'reviewer'].includes(key)).sort());
      assert.doesNotMatch(JSON.stringify(evidence), /fixture-|Private synthetic|submittedAt|deliveredAt/);
      assert.throws(() => appendScore(input.replace('"v1"', '"v2"'), projection));
      input = appendScore(input, projection);
      assert.throws(() => appendScore(input, projection), /Already scored/);
      writeFileSync(join(dir, row.evidenceFile), JSON.stringify(evidence));
      return evidence;
    });
    const combined = JSON.parse(input);
    assert.deepEqual(combined.historicalScores, original.historicalScores);
    assert.deepEqual(combined.scores.slice(0, -2), previous);
    writeFileSync(join(temp, index), input);

    process.chdir(temp);
    const [data, app, reviews, catalog, hub, comparisons] = await Promise.all([
      loadBenchmarkLabStaticData(), loadAppEngineScoreMap(), loadAppEngineScoreReviewMap(),
      loadCatalog(), loadHubEngineScoreData(), loadEngineScores(),
    ]);
    const models = structuredClone(listRuntimeModels());
    for (const item of models) if (slugs.some(slug => slug === item.id)) item.publication.model.published = true;
    const page = buildBenchmarkPageData(data, { status: 'unavailable', windowDays: 30, asOf: null, rows: [] }, models);
    assert.equal(page.latency.rows.length, 0);
    for (const evidence of expected) {
      const slug = evidence.modelSlug;
      const row = data.scores.find(r => r.modelSlug === slug)!;
      const score = evidence.editorialReview.overall;
      assert.equal(computeBenchmarkOverall(row), score);
      assert.equal(resolvePublishedOverall(row), score);
      assert.equal(page.scores.find(r => r.modelSlug === slug)?.overall, score);
      assert.equal(Object.values(page.scores.find(r => r.modelSlug === slug)!.metrics).filter(Number.isFinite).length, 11);
      assert.equal(app[slug], score);
      assert.equal(reviews[slug], 'editorial-estimated');
      assert.equal(catalogOverall(catalog.get(slug)), score);
      assert.equal(hub.scores.get(slug), score);
      assert.equal(compareOverall(comparisons.get(slug)), score);
      assert.equal(hub.reviews[slug], reviews[slug]);
      assert.equal(comparisons.get(slug)?.review?.status, reviews[slug]);
      assert.equal(catalog.get(slug)?.review?.status, reviews[slug]);
      assert.deepEqual(row.review?.disclosure, evidence.publicCopy);
      assert.deepEqual(page.specs.find(s => s.modelSlug === slug)?.inputModes, ['textToVideo', 'imageToVideo', 'videoToVideo']);
      const spec = data.specs.find(s => s.modelSlug === slug)!;
      const engine = getFalEngineById(slug)!;
      assert.deepEqual(spec.keySpecs?.aspectRatios, engine.engine.aspectRatios);
      assert.deepEqual(spec.keySpecs?.outputFormats, ['MP4']);
      for (const key of ['referenceToVideo', 'videoToVideo', 'referenceVideo', 'referenceAudio', 'extension']) {
        assert.equal(spec.keySpecs?.[key], 'Supported', slug + ' ' + key);
      }
      assert.equal((spec.keySpecs?.workflows as string[]).length, 6);
      for (const locale of ['en', 'fr', 'es'] as const) {
        const { keySpecRows } = buildModelPageSpecProjection({
          engine, keySpecs: spec.keySpecs, locale, isImageEngine: false, showPriceInSpecs: false,
        });
        const rows = buildCinematicSpecRows(keySpecRows, engine.engine, locale, false);
        const exports = buildCinematicSpecExports({ title: slug, rows, source: '/models/' + slug + '#specs', locale });
        for (const text of Object.values(exports)) {
          assert.match(text, /24 fps/);
          assert.match(text, /720p/);
          assert.match(text, /1080p/);
          assert.equal(/4K/.test(text), slug === slugs[0]);
          assert.doesNotMatch(text, /480p|Draft|\bMOV\b|H\.26[45]|undefined/i);
          if (locale !== 'en') assert.doesNotMatch(text, /Optional|Supported|Prompt-based|watermark|start image/i);
        }
      }
    }
    const metrics = buildComparisonMetrics({ compareCopy: {}, leftScore: comparisons.get(slugs[0])!,
      rightScore: comparisons.get(slugs[1])!, pairHasNativeAudio: true, speedScores: { leftScore: null, rightScore: null } });
    assert.equal(metrics.length, 10);
    assert(metrics.every(m => m.leftEstimated && m.rightEstimated && m.leftValue !== null && m.rightValue !== null));
  } finally {
    process.chdir(base);
    rmSync(temp, { recursive: true, force: true });
  }
  assert.equal(readFileSync(index, 'utf8'), raw);
});
