import assert from 'node:assert/strict';
import test from 'node:test';
import methodology from '../data/benchmarks/benchmark-methodology.v1.json' with { type: 'json' };
import scores from '../data/benchmarks/engine-scores.v1.json' with { type: 'json' };
import {
  computeBenchmarkOverall,
  loadBenchmarkLabStaticData,
  loadBenchmarkScoreSlugs,
} from '../frontend/server/benchmark-lab-data';

test('benchmark methodology is versioned and preserves the current overall formula', () => {
  assert.equal(methodology.version, '1.1.0');
  assert.equal(methodology.effectiveDate, '2026-10-19');
  assert.deepEqual(methodology.overallFormula.fields, ['fidelity', 'motion', 'consistency']);
  assert.equal(methodology.overallFormula.method, 'arithmetic_mean');
  assert.equal(methodology.overallFormula.roundToDecimals, 1);
  assert.equal(methodology.criteria.length, 11);
  assert.equal(new Set(methodology.criteria.map((criterion) => criterion.id)).size, 11);
  assert.equal(methodology.promptPack.length, 8);
  assert.ok(methodology.promptPack.every((entry) => entry.language === 'en-US'));
  assert.ok(methodology.promptPack.every((entry) => entry.prompt.length >= 120));
  assert.deepEqual(methodology.operationalLatency, {
    windowDays: 30,
    minimumCompletedJobs: 30,
    minimumDistinctUsers: 5,
    medianPercentile: 0.5,
    slowPercentile: 0.9,
  });
});

test('static loader returns the current score and specification sources unchanged', async () => {
  const data = await loadBenchmarkLabStaticData();
  assert.equal(data.scores.length, scores.scores.length);
  assert.ok(data.specs.length >= data.scores.length);
  assert.equal(data.methodology.version, '1.1.0');
  assert.equal(data.scores.find((row) => row.modelSlug === 'sora-2')?.last_updated, '2026-01-27');
});

test('overall score stays aligned with current model and compare hubs', () => {
  assert.equal(computeBenchmarkOverall({ fidelity: 8.4, motion: 7.9, consistency: 7.4 }), 7.9);
  assert.equal(computeBenchmarkOverall({ fidelity: 8.4, motion: null, consistency: undefined }), 8.4);
  assert.equal(computeBenchmarkOverall({}), null);
});

test('Seedance 2.5 exposes a complete production scorecard', () => {
  const score = scores.scores.find((row) => row.modelSlug === 'seedance-2-5');
  assert.ok(score);

  for (const criterion of methodology.criteria) {
    const value = score[criterion.id as keyof typeof score];
    assert.equal(typeof value, 'number', `${criterion.id} must be published`);
    assert.ok(Number(value) > 0, `${criterion.id} must not use zero as a scored value`);
  }
  assert.equal(computeBenchmarkOverall(score), 9.1);
});

test('Seedance 2.5 specifications expose the factual public model card contract', async () => {
  const data = await loadBenchmarkLabStaticData();
  const spec = data.specs.find((row) => row.modelSlug === 'seedance-2-5');
  assert.ok(spec?.keySpecs);

  assert.equal(spec.keySpecs.maxDuration, '4-30s');
  assert.equal(spec.keySpecs.maxResolution, '480p / 720p / 1080p / 4K');
  assert.deepEqual(spec.keySpecs.outputFormats, ['MP4', 'MOV', 'MP4 1080p / 4K: HEVC 10-bit']);
  assert.deepEqual(spec.keySpecs.aspectRatios, [
    '21:9',
    '16:9',
    '4:3',
    '1:1',
    '3:4',
    '9:16',
  ]);
  assert.deepEqual(spec.keySpecs.fpsOptions, ['24 fps']);
  assert.equal(spec.keySpecs.nativeAudioGeneration, 'Optional');
  assert.deepEqual(spec.keySpecs.workflows, [
    'Text-to-video',
    'Image-to-video',
    'Reference-to-video',
    'Video editing',
    'Extension',
  ]);
  assert.equal(spec.keySpecs.referenceLimit, 'Up to 50 combined references');
  assert.equal(spec.keySpecs.referenceImageStyle, 'Up to 30 image references');
  assert.equal(spec.keySpecs.referenceVideo, 'Up to 10 video references');
  assert.equal(spec.keySpecs.referenceAudio, 'Up to 10 audio references');
  assert.deepEqual(spec.sources, [
    'https://docs.byteplus.com/en/docs/ModelArk/seedance-2-5',
    'https://docs.byteplus.com/en/docs/ModelArk/create-video-generation-task-api',
    'https://seed.bytedance.com/en/blog/one-take-creation-flexible-referencing-introducing-seedance-2-5',
  ]);
  assert.equal(spec.provenance?.basis, 'maxvideoai-release-candidate-contract');
  assert.match(spec.provenance?.note ?? '', /Normal LAS Edit remains 480p\/720p/);
  assert.match(spec.provenance?.note ?? '', /no separate lip-sync control/i);
});

test('score slug lookup exposes the exact current editorial roster', async () => {
  const slugs = await loadBenchmarkScoreSlugs();
  assert.equal(slugs.size, scores.scores.length + 2);
  assert.ok(slugs.has('happywan'));
  assert.ok(slugs.has('happywan-prime'));
  assert.ok(slugs.has('kling-3-pro'));
  assert.ok(slugs.has('dreamina-seedance-2-0-mini'));
  assert.ok(slugs.has('seedance-2-5'));
  assert.ok(slugs.has('minimax-h3'));
});
