import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import methodology from '../data/benchmarks/benchmark-methodology.v1.json' with { type: 'json' };
import { listRuntimeModels } from '../frontend/config/model-runtime';
import { computeBenchmarkOverall, resolvePublishedOverall } from '../frontend/lib/benchmark-overall';
import { loadBenchmarkLabStaticData } from '../frontend/server/benchmark-lab-data';
import { loadAppEngineScoreMap, loadAppEngineScoreReviewMap } from '../frontend/src/server/engine-scores';
import { buildBenchmarkPageData } from '../frontend/app/(localized)/[locale]/(marketing)/benchmarks/_lib/benchmark-page-data';
import { loadHubEngineScoreData } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/_lib/ai-video-engines-scores';
import { loadEngineScores } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-data-loaders';
import { computeOverall as compareOverall } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-score-utils';
import { computeOverall as catalogOverall, loadEngineScores as loadCatalog } from '../frontend/app/(localized)/[locale]/(marketing)/models/_lib/models-catalog-utils';

// Use a clean process for the actual score readers. The protocol simulations run in a disposable directory.

test('the standard launch grade is distinct from the technical mean and agrees across readers', async () => {
  const slug = 'seedance-2-6';
  const index = JSON.parse(readFileSync('data/benchmarks/engine-scores.v1.json', 'utf8'));
  const rows = index.scores.filter((r: {modelSlug: string}) => r.modelSlug === slug);
  assert.equal(rows.length, 1);
  const row = rows[0];
  assert.equal(row.reviewStatus, 'editorial-estimated');
  assert.equal(row.evidenceFile, slug + '-evidence.v1.json');
  assert.equal(row.editorialOverall, 9.2);
  const evidence = JSON.parse(readFileSync('data/benchmarks/' + row.evidenceFile, 'utf8'));
  const { editorialReview: review, criterionAssessments, publicCopy } = evidence;
  assert.equal(evidence.modelSlug, slug);
  assert.equal(evidence.modelVersion, 'dreamina-seedance-2-6-261215');
  assert.equal(review.controlledBenchmark, false);
  assert.equal(review.independentReviewCompleted, false);
  assert.equal(review.promptPackCompleted, false);
  assert.equal(review.standardSamples, 5);
  assert.equal(review.filmSamples, 4);
  assert.deepEqual(review.overallFields, methodology.overallFormula.fields);
  assert.equal(row.last_updated, evidence.reviewedAt);
  assert.equal(review.technicalMean, 8.6);
  assert.equal(computeBenchmarkOverall(row), review.technicalMean);
  assert.equal(review.overall, row.editorialOverall);
  assert.ok(review.overallBasis);
  assert.equal(resolvePublishedOverall(row), review.overall);
  assert.equal(resolvePublishedOverall({ ...row, reviewStatus: undefined }), review.technicalMean);
  assert.deepEqual(Object.keys(criterionAssessments).sort(), methodology.criteria.map(c => c.id).sort());
  const ids = new Set(evidence.sources.map((s: { id: string }) => s.id));
  for (const { id } of methodology.criteria) {
    const field = criterionAssessments[id];
    assert.equal(field.score, row[id]);
    assert.ok(field.score > 0 && field.score <= 10);
    assert.equal(field.confidence, row.reviewConfidence[id]);
    assert.ok(field.sourceIds.length && field.sourceIds.every((source: string) => ids.has(source)));
  }
  assert.equal(criterionAssessments.textRendering.confidence, 'low');
  assert.doesNotMatch(JSON.stringify(evidence), /job_|camgraph|ownerId|[?&]X-Amz-|localhost|@[a-z]+\./i);
  const [data, app, reviews, catalog, hub, comparisons] = await Promise.all([
    loadBenchmarkLabStaticData(), loadAppEngineScoreMap(), loadAppEngineScoreReviewMap(),
    loadCatalog(), loadHubEngineScoreData(), loadEngineScores(),
  ]);
  const page = buildBenchmarkPageData(data, { status: 'unavailable', windowDays: 30, asOf: null, rows: [] });
  const benchmark = page.scores.find(r => r.modelSlug === slug);
  if (!listRuntimeModels().find(m => m.id === slug)?.publication.model.published) {
    assert.equal(benchmark, undefined);
    return;
  }
  assert.ok(benchmark);
  assert.equal(benchmark.review?.assigned, true);
  assert.equal(comparisons.get(slug)?.review?.assigned, true);
  assert.equal(Object.values(benchmark.metrics).filter(Number.isFinite).length, 11);
  for (const value of [benchmark.overall, app[slug], catalogOverall(catalog.get(slug)), hub.scores.get(slug), compareOverall(comparisons.get(slug))]) {
    assert.equal(value, review.overall);
  }
  assert.equal(reviews[slug], 'editorial-estimated');
  assert.equal(hub.reviews[slug], 'editorial-estimated');
  assert.equal(comparisons.get(slug)?.review?.status, 'editorial-estimated');
  for (const locale of ['en', 'fr', 'es'] as const) {
    assert.equal(benchmark.review?.disclosure[locale], publicCopy[locale]);
    assert.ok(publicCopy[locale].length < 130);
  }
});
