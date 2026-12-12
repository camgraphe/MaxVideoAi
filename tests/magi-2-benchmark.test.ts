import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import { MAGI_2_ASPECT_RATIOS, MAGI_2_ID as slug, MAGI_2_MODES } from '../frontend/lib/magi-2';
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
import { parseModelCinematicContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-content';
import evidence from '../data/benchmarks/magi-2-evidence.v1.json' with { type: 'json' };

const review = evidence.editorialReview;

test('MAGI-2 has eleven sourced grades and an explicit editorial decision separate from the technical mean', async () => {
  const data = await loadBenchmarkLabStaticData();
  const matches = data.scores.filter(item => item.modelSlug === slug);
  assert.equal(matches.length, 1);
  const [row] = matches;
  assert.equal(row.review?.status, 'editorial-estimated');
  assert.equal(row.review?.assigned, true);
  assert.equal(row.evidenceFile, 'magi-2-evidence.v1.json');
  assert.equal(row.last_updated, evidence.reviewedAt);
  assert.equal(review.controlledBenchmark, false);
  assert.equal(review.samples.length, 8);
  assert.equal(new Set(review.samples.map(sample => sample.sha256)).size, 8);
  assert.deepEqual(new Set(review.samples.map(sample => sample.mode)), new Set(MAGI_2_MODES));
  assert.deepEqual(review.overallFields, data.methodology.overallFormula.fields);
  assert.equal(computeBenchmarkOverall(row), review.technicalMean);
  assert.equal(review.technicalMean, 8.3);
  assert.equal(resolvePublishedOverall(row), 9);
  assert.equal(review.overall, 9);
  assert.equal(resolvePublishedOverall({ ...row, reviewStatus: undefined }), review.technicalMean);
  assert.equal(resolvePublishedOverall({ ...row, editorialOverall: 11 }), review.technicalMean);
  const sources = new Set(evidence.sources.map(item => item.id));
  assert.equal(Object.keys(evidence.criterionAssessments).length, 11);
  for (const { id } of data.methodology.criteria) {
    const assessment = evidence.criterionAssessments[id as keyof typeof evidence.criterionAssessments];
    assert.ok(assessment.score > 0 && assessment.score <= 10, id);
    assert.equal(assessment.score, row[id]);
    assert.ok(assessment.rationale && assessment.confidence && assessment.sourceIds.length);
    assert.ok(assessment.sourceIds.every(source => sources.has(source)));
  }
  for (const other of data.scores.filter(item => item.editorialOverall === undefined)) {
    assert.equal(resolvePublishedOverall(other), computeBenchmarkOverall(other), other.modelSlug);
  }
});

test('MAGI-2 trial value and delivery notes use like-for-like durations without publishing a retail rate', () => {
  const { magi2, seedance25 } = review.supplierComparison;
  assert.equal(magi2.estimatedUsd, 12 * magi2.usdPerSecond);
  assert.equal(seedance25.tokens, 12 * seedance25.width * seedance25.height * seedance25.fps / 1024);
  assert.equal(seedance25.estimatedUsd, Number((seedance25.tokens * seedance25.usdPerMillionTokens / 1e6).toFixed(6)));
  const trials = review.samples.filter(item => item.durationSec === 12);
  assert.deepEqual(trials.filter(item => item.mode === 't2v').map(item => Math.round(item.deliverySec)), [154, 154]);
  assert.equal(Math.round(trials.find(item => item.mode === 'v2v')!.deliverySec), 423);
  assert.ok(trials.every(item => item.previewCents === 100 * magi2.estimatedUsd));
  assert.equal(review.samples.reduce((sum, item) => sum + item.previewCents, 0), 904);
  for (const [locale, text] of Object.entries(evidence.publicCopy)) {
    assert.ok(text.includes(new Intl.NumberFormat(locale).format(review.technicalMean)));
    assert.match(text, /2 min 34 s/);
    assert.match(text, /7 min 03 s/);
    assert.doesNotMatch(text, /\$|€|USD/);
  }
});

test('MAGI-2 publishes the same qualified grade in the app, model cards, comparisons and ranking', async () => {
  const [data, app, reviews, catalog, hub, comparisons] = await Promise.all([
    loadBenchmarkLabStaticData(), loadAppEngineScoreMap(), loadAppEngineScoreReviewMap(),
    loadCatalog(), loadHubEngineScoreData(), loadEngineScores(),
  ]);
  const page = buildBenchmarkPageData(data, { status: 'unavailable', windowDays: 30, asOf: null, rows: [] });
  const row = page.scores.find(item => item.modelSlug === slug)!;
  assert.equal(row.overall, review.overall);
  assert.equal(Object.values(row.metrics).filter(Number.isFinite).length, 11);
  assert.ok(!page.launchScores.some(item => item.modelSlug === slug));
  assert.equal(app[slug], review.overall);
  assert.equal(reviews[slug], 'editorial-estimated');
  assert.equal(catalogOverall(catalog.get(slug)), review.overall);
  assert.equal(hub.scores.get(slug), review.overall);
  assert.equal(compareOverall(comparisons.get(slug)), review.overall);
  assert.equal(hub.reviews[slug], reviews[slug]);
  assert.equal(comparisons.get(slug)?.review?.status, reviews[slug]);
  assert.equal(catalog.get(slug)?.review?.status, reviews[slug]);
  const spec = page.specs.find(item => item.modelSlug === slug)!;
  assert.deepEqual(spec.inputModes, ['textToVideo', 'imageToVideo', 'videoToVideo']);
  assert.match(spec.sourceUrl!, /^https:\/\/clipia\.ai\//);
  assert.equal(page.latency.rows.length, 0);
});

test('MAGI-2 spec tables, clipboard and CSV have the same complete, localized settings in all locales', async () => {
  const data = await loadBenchmarkLabStaticData();
  const engine = getFalEngineById(slug)!;
  const specs = data.specs.filter(item => item.modelSlug === slug);
  assert.equal(specs.length, 1);
  const [{ keySpecs, sources }] = specs;
  assert.deepEqual(keySpecs?.aspectRatios, [...MAGI_2_ASPECT_RATIOS]);
  assert.equal(keySpecs?.referenceAudio, 'Up to 5 clips, 30s total');
  const score = data.scores.find(item => item.modelSlug === slug)!;
  for (const locale of ['en', 'fr', 'es'] as const) {
    const raw = JSON.parse(readFileSync(`content/models/${locale}/magi-2.json`, 'utf8'));
    const content = parseModelCinematicContent(raw.cinematic, slug);
    assert.equal(content.specsReviewedAt, evidence.reviewedAt);
    assert.ok(sources?.includes(raw.prompting.section.guide.href));
    assert.doesNotMatch(JSON.stringify(sources), /sand[. _-]?ai/i);
    assert.ok(['sand-guide', 'sand-release', 'sand-ark'].every(id =>
      evidence.sources.some(source => source.id === id && source.kind === 'provider')));
    assert.ok(!('scorecard' in raw.cinematic), 'Model guides leave scorecards to comparisons and rankings');
    for (const citation of [raw.prompting.section.guide, content.providerCapabilities?.source]) {
      assert.ok(citation?.href && evidence.sources.some(source => source.url === citation.href));
    }
    assert.equal(score.review?.disclosure[locale], evidence.publicCopy[locale]);
    const { keySpecRows } = buildModelPageSpecProjection({
      engine, keySpecs, locale, isImageEngine: false, showPriceInSpecs: false,
    });
    const rows = buildCinematicSpecRows(keySpecRows, engine.engine, locale, false);
    assert.equal(new Set(rows.map(row => row.id)).size, 17);
    const exports = buildCinematicSpecExports({ title: 'MAGI-2', rows, source: '/models/magi-2#specs', locale });
    for (const value of Object.values(exports)) {
      assert.doesNotMatch(value, /pending|en attente|pendiente|undefined|\$0\.08/i);
      assert.match(value, /25 fps/);
      assert.match(value, /MP4 \(H\.264\)/);
      assert.match(value, /1080p/);
      assert.match(value, /2026/);
      if (locale !== 'en') assert.doesNotMatch(value, /Optional|Supported|Up to|Prompt-directed|watermark/);
    }
  }
});
