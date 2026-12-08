import assert from 'node:assert/strict';
import test from 'node:test';
import { selectEngineAverageTiming, selectGenerationTiming, type GenerationTimingCell } from '../frontend/lib/generation-timing';
import { getRenderEta } from '../frontend/lib/render-eta';
import type { EngineCaps } from '../frontend/types/engines';

function cell(overrides: Partial<GenerationTimingCell> = {}): GenerationTimingCell {
  return { mode: null, durationSec: null, resolution: null, sampleCount: 10, averageDurationMs: 100_000,
    recentSampleCount: 10, recentAverageDurationMs: 100_000, ...overrides };
}
const settings = { mode: 'i2v', resolution: '720p', durationSec: 5 };

test('exact settings use their own ten-render mean, normalized resolution and correct sample count', () => {
  const cells = [cell(), cell({ mode: 'i2v', averageDurationMs: 200_000, recentAverageDurationMs: 200_000 }),
    cell({ ...settings, averageDurationMs: 300_000, recentAverageDurationMs: 300_000 }),
    cell({ ...settings, resolution: '1080p', averageDurationMs: 900_000, recentAverageDurationMs: 900_000 })];
  const engine = { timingCells: cells, avgDurationMs: 500_000 } as EngineCaps;
  assert.deepEqual(selectGenerationTiming(cells, { ...settings, resolution: ' 720P ' }), { averageDurationMs: 300_000, sampleCount: 10 });
  assert.equal(getRenderEta(engine, 5, settings).seconds, 300);
  assert.equal(getRenderEta(engine, 10, settings).seconds, 200, 'unseen duration uses mode mean, no invented duration multiplier');
  assert.equal(getRenderEta(engine, 5, { ...settings, mode: 't2v' }).seconds, 100);
  assert.equal(getRenderEta(engine, 5, { ...settings, resolution: '1080p' }).seconds, 900);
});

test('one observation is blended, empty matrix retains the existing heuristic', () => {
  const cells = [cell(), cell({ ...settings, sampleCount: 1, recentSampleCount: 1, averageDurationMs: 600_000, recentAverageDurationMs: 600_000 })];
  assert.equal(selectGenerationTiming(cells, settings)?.averageDurationMs, 200_000);
  assert.equal(getRenderEta({ id: 'new-model', timingCells: [] } as unknown as EngineCaps, 5, settings).source, 'heuristic');
});

test('old data seeds estimates without overpowering recent observations', () => {
  assert.equal(selectGenerationTiming([cell({ recentSampleCount: 0, recentAverageDurationMs: null })], {})?.averageDurationMs, 100_000);
  assert.equal(selectGenerationTiming([cell({ sampleCount: 1001, averageDurationMs: 100_800_000 / 1001, recentSampleCount: 1, recentAverageDurationMs: 800_000 })], {})?.averageDurationMs, 1_300_000 / 6);
  assert.equal(selectGenerationTiming([cell({ sampleCount: 1005, recentSampleCount: 5, recentAverageDurationMs: 800_000 })], {})?.averageDurationMs, 800_000);
});


test('an unstable matching cohort retains all measurements but falls back to its broader reference', () => {
  const unstable = cell({ ...settings, averageDurationMs: 600_000, recentAverageDurationMs: 600_000, recentStdDevDurationMs: 2_000_000 });
  assert.equal(selectGenerationTiming([cell(), unstable], settings)?.averageDurationMs, 100_000);
  assert.equal(unstable.averageDurationMs, 600_000, 'no observation or raw mean is discarded');
});

test('a volatile engine-wide mean is rejected and cannot return through the legacy average', () => {
  const volatile = cell({ sampleCount: 3, recentSampleCount: 3, averageDurationMs: 1_551_997, recentAverageDurationMs: 1_551_997,
    stdDevDurationMs: 1_270_000, recentStdDevDurationMs: 1_270_000 });
  assert.equal(selectGenerationTiming([volatile], {}), null);
  const result = getRenderEta({ id: 'wan-3-prime', timingCells: [volatile], avgDurationMs: 1_551_997 } as EngineCaps, 15);
  assert.equal(result.source, 'heuristic');
  assert.notEqual(result.seconds, 1552);
});

function observedDuration(seconds: number, medianMs: number, count = 5) {
  return cell({
    ...settings, durationSec: seconds, sampleCount: count, recentSampleCount: count,
    recentMedianDurationMs: medianMs, recentAverageDurationMs: medianMs, averageDurationMs: medianMs,
  });
}

test('recent neighbors interpolate within the same mode and resolution and yield to incoming exact samples', () => {
  const request = { ...settings, durationSec: 6 };
  const lower = observedDuration(5, 80_000);
  const upper = observedDuration(8, 140_000);
  const otherCells = [
    { ...observedDuration(6, 800_000), resolution: '1080p' },
    { ...observedDuration(7, 900_000), mode: 't2v' },
    { ...observedDuration(7, 500_000), recentSampleCount: 0, recentMedianDurationMs: null },
    observedDuration(7, 400_000, 4),
  ];
  const cells = [cell(), upper, ...otherCells, lower];
  assert.equal(selectGenerationTiming(cells, request)?.averageDurationMs, 100_000);
  for (let count = 1; count <= 5; count++) {
    const exact = observedDuration(6, 150_000, count);
    assert.equal(selectGenerationTiming([...cells, exact], request)?.averageDurationMs, 100_000 + 10_000 * count);
  }
  assert.equal(selectGenerationTiming([cell(), upper], request)?.averageDurationMs, 140_000);
  assert.equal(selectGenerationTiming([cell(), upper], { ...request, durationSec: 3 })?.averageDurationMs, 100_000);
});

test('recent neighboring waits can replace stale exact history', () => {
  const old = { ...observedDuration(5, 900_000, 90), recentSampleCount: 0, recentMedianDurationMs: null,
    priorMedianDurationMs: 900_000, recentAverageDurationMs: null };
  assert.equal(selectGenerationTiming([old, observedDuration(6, 120_000)], settings)?.averageDurationMs, 120_000);
  assert.equal(selectGenerationTiming([old], settings)?.averageDurationMs, 900_000);
});

test('typical waits resist a long tail, retain arithmetic picker averages, and adapt across the 30-day boundary', () => {
  const current = cell({ recentMedianDurationMs: 60_000, recentAverageDurationMs: 200_000 });
  assert.equal(selectGenerationTiming([current], {})?.averageDurationMs, 60_000);
  assert.equal(selectEngineAverageTiming([current])?.averageDurationMs, 200_000);
  const mixed = { ...current, sampleCount: 102, recentSampleCount: 2, priorMedianDurationMs: 30_000 };
  assert.equal(selectGenerationTiming([mixed], {})?.averageDurationMs, (5 * 30_000 + 2 * 60_000) / 7);
});
