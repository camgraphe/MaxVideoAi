import assert from 'node:assert/strict';
import test from 'node:test';
import { replayWanPrime, type ReplayGroup } from '../frontend/app/(core)/admin/routing/_lib/wan-replay';
import { routingScenarios } from '../frontend/app/(core)/admin/routing/_lib/routing-scenarios';
import { rankQuotedOffers } from '../frontend/src/lib/video-purchase-decision';
import { buildApimartWanRequest, ApimartSubmitError } from '../frontend/src/server/video-providers/apimart/wan-prime';
import type { AlibabaMedia } from '../frontend/src/server/video-providers/alibaba-model-studio/types';

const group: ReplayGroup = { jobs: 1, mode: 'ref2v', duration: 4, resolution: '720p', ratio: '16:9',
  images: 2, videos: 0, audioRefs: 0, startFrame: false, endFrame: false, document: false, unreviewed: false, cents: 56, currency: 'USD' };

test('historical replay partitions every purchase, respects customer ceilings and weighs grouped prices', () => {
  const result = replayWanPrime([
    { ...group, jobs: 4 }, { ...group, cents: 42 }, { ...group, cents: 41, jobs: 2 },
    { ...group, images: null }, { ...group, startFrame: null }, { ...group, currency: 'EUR' },
    { ...group, audioRefs: 1 }, { ...group, unreviewed: true }, { ...group, videos: 1 },
    { ...group, images: 0, mode: 'i2v', startFrame: true, endFrame: true },
  ]);
  assert.deepEqual(result, {
    firstChoices: { apimart: 6 }, total: 14, eligible: 6, threeRoutes: 5, outsideCoverage: 3, missingFacts: 3, overCeiling: 2,
    baselineMicros: 560000 * 6, purchaseMicros: 411440 * 6, modes: { t2v: 0, i2v: 1, ref2v: 5 },
  });
  assert.equal(replayWanPrime([]).total, 0);
});

test('Wan canary retains ordered frame roles and accepts up to ten reference images', () => {
  const make = (media: AlibabaMedia[]) => buildApimartWanRequest({ model: 'wan3.0-video-prime',
    input: { prompt: 'A camera movement', media }, parameters: { duration: 4, resolution: '720P', watermark: false, audio: false } });
  const first: AlibabaMedia = { type: 'first_frame', url: 'https://owned.example/first' };
  const last: AlibabaMedia = { type: 'last_frame', url: 'https://owned.example/last' };
  const refs: AlibabaMedia[] = Array.from({length: 10}, (_, i) => ({ type: 'reference_image', url: 'https://owned.example/r' + i }));
  assert.deepEqual(make([last, first]).image_urls, [first.url, last.url]);
  assert.equal(make([first]).generation_type, 'frame');
  assert.deepEqual(make(refs).image_urls, refs.map(r => r.url));
  assert.equal(make(refs).generation_type, 'reference');
  for (const invalid of [[last], [first, first], [first, last, last], [first, refs[0]], [...refs, refs[0]],
    [{ type: 'reference_audio', url: 'https://owned.example/audio' } as const]]) {
    assert.throws(() => make(invalid), ApimartSubmitError);
  }
});

test('scenario prices and reachable suppliers distinguish installed host offers, comparison cards and Seedance direct', () => {
  const scenarios = routingScenarios();
  for (const [id, first, micros, count] of [
    ['standard-reference', 'videorouter', 679575, 5], ['standard-image', 'videorouter', 226013, 5],
    ['standard-1080-reference', 'videorouter', 1356075, 5], ['standard-seven-references', 'videorouter', 611618, 5],
    ['h3-two-references-10s', 'videorouter', 410000, 2], ['h3-references', 'videorouter', 410000, 2],
    ['h3-text', 'videorouter', 615000, 2], ['h3-768-two-references', 'fal', 600000, 1],
    ['h3-native-frames', 'videorouter', 615000, 2], ['h3-768-nine-references', 'videorouter', 410000, 2],
    ['kling-v4-text', 'videorouter', 2047438, 2], ['kling-v4-four-references', 'videorouter', 1367863, 2],
    ['seedance-reference', 'byteplus_modelark', 5094270, 1], ['seedance-text', 'byteplus_modelark', 723876, 1],
    ['seedance-image', 'byteplus_modelark', 427219, 1],
  ] as const) {
    const scenario = scenarios.find(s => s.id === id)!;
    const decision = rankQuotedOffers(scenario.candidates, { ceilingMicros: scenario.ceiling, strategy: scenario.strategy });
    assert.equal(decision.order[0], first);
    assert.equal(decision.order.length, count);
    assert.equal(decision.candidates.find(c => c.provider === first)?.costMicros, micros);
  }
});


test('prospective scenarios use the installed supplier and its actual wire format without historical receipts', () => {
  const scenarios = routingScenarios();
  for (const [id, costMicros] of [
    ['prime-portrait-frames', 1302160], ['h3-square-seven', 574000], ['kling-v4-square-text', 1228463],
  ] as const) {
    const scenario = scenarios.find(item => item.id === id)!;
    const offers = rankQuotedOffers(scenario.candidates.filter(c => !c.simulationOnly && !c.pilotOnly),
      { ceilingMicros: scenario.ceiling, strategy: scenario.strategy });
    assert.equal(offers.order[0], 'videorouter');
    assert.equal(offers.candidates.find(c => c.provider === 'videorouter')?.costMicros, costMicros);
    const body = scenario.inputExamples.find(example => example.provider === 'videorouter')?.input;
    assert.ok(body && 'model' in body);
    if (id === 'prime-portrait-frames') {
      assert.ok('start_image_url' in body && 'end_image_url' in body);
      assert.equal('aspect_ratio' in body, false);
    } else {
      assert.ok('aspect_ratio' in body && body.aspect_ratio === '1:1');
    }
  }
});
