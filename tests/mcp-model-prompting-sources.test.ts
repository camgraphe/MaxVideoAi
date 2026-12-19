import assert from 'node:assert/strict';
import test from 'node:test';

import {
  getAgentModelPromptingSources,
  listAgentModelPromptingSourceRecords,
  parseAgentModelPromptingSources,
} from '../frontend/src/server/agent-api/model-prompting-sources';

const knownEngineIds = new Set([
  'gemini-omni-flash',
  'gpt-image-2',
  'minimax-h3',
  'seedance-2-0',
  'seedance-2-5',
  'veo-3-1',
]);

function validRecord() {
  return {
    id: 'google-veo-3-1-prompting',
    provider: 'Google',
    title: 'Ultimate prompting guide for Veo 3.1',
    url: 'https://cloud.google.com/blog/products/ai-machine-learning/ultimate-prompting-guide-for-veo-3-1',
    modelIds: ['veo-3-1'],
    modes: ['t2v', 'i2v'],
    reviewedAt: '2026-08-28',
  };
}

test('official prompting sources are reviewed, model-scoped, immutable, and free of pricing claims', () => {
  const records = listAgentModelPromptingSourceRecords();
  const sourcesByModel = new Map<string, number>();
  const addedReviewDates: Record<string, string> = {
    'byteplus-seedream-5-5-prompting': '2026-11-13',
    'byteplus-seedream-5-0-flash-prompting': '2026-11-13',
    'google-nano-banana-3-prompting': '2026-12-09',
    'byteplus-seedance-2-6-prompting': '2026-12-19',
  };

  assert.ok(records.length >= 9);
  for (const record of records) {
    assert.match(record.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.match(record.url, /^https:\/\//);
    if (Object.hasOwn(addedReviewDates, record.id)) assert.equal(record.reviewedAt, addedReviewDates[record.id]);
    else assert.match(record.reviewedAt, /^2026-(08-28|09-01|09-15|10-22|11-05)$/);
    assert.ok(record.modelIds.length >= 1);
    assert.ok(record.modes.length >= 1);
    assert.ok(Object.isFrozen(record));
    assert.ok(Object.isFrozen(record.modelIds));
    assert.ok(Object.isFrozen(record.modes));
    assert.doesNotMatch(JSON.stringify(record), /\$|€|£|price|cost|credit/i);
    for (const modelId of record.modelIds) {
      sourcesByModel.set(modelId, (sourcesByModel.get(modelId) ?? 0) + 1);
    }
  }

  assert.ok(records.some((record) => record.modelIds.includes('gemini-omni-flash')));
  assert.ok(records.some((record) => record.modelIds.includes('gpt-image-2')));
  assert.ok(records.some((record) => record.modelIds.includes('gpt-image-2-5-flare')));
  assert.ok(records.some((record) => record.modelIds.includes('gpt-image-2-5-sunburst')));
  assert.ok(records.some((record) => record.modelIds.includes('minimax-h3')));
  const nanoBanana3 = records.find((record) => record.id === 'google-nano-banana-3-prompting');
  assert.ok(nanoBanana3);
  assert.deepEqual(nanoBanana3.modelIds, ['nano-banana-3']);
  assert.deepEqual(nanoBanana3.modes, ['t2i', 'i2i']);
  assert.equal(new URL(nanoBanana3.url).hostname, 'docs.cloud.google.com');
  assert.ok(records.some((record) => record.modelIds.includes('seedance-2-0')));
  assert.ok(records.some((record) => record.modelIds.includes('seedance-2-5')));
  const seedance26 = records.find((record) => record.id === 'byteplus-seedance-2-6-prompting');
  assert.ok(seedance26);
  assert.deepEqual(seedance26.modelIds, ['seedance-2-6']);
  assert.deepEqual(seedance26.modes, ['t2v', 'i2v', 'ref2v', 'v2v', 'extend']);
  assert.equal(seedance26.url, 'https://docs.byteplus.com/en/docs/modelark/seedance-2-6');
  assert.ok(records.some((record) => record.modelIds.includes('veo-3-1')));
  assert.ok(records.some((record) => record.modelIds.includes('wan-3') && new URL(record.url).hostname === 'docs.modelstudio.console.alibabacloud.com'));
  assert.ok(records.some((record) => record.modelIds.includes('grok-imagine-video-1-5') && new URL(record.url).hostname === 'docs.x.ai'));
  assert.ok(records.some((record) => record.modelIds.includes('flux-3') && new URL(record.url).hostname === 'bfl.ai'));
  assert.equal(records.some((record) => new URL(record.url).hostname.endsWith('fal.ai')), false);
  assert.ok([...sourcesByModel.values()].every((count) => count <= 3));

  const veo = getAgentModelPromptingSources('veo-3-1');
  assert.deepEqual(veo.map((source) => source.provider), ['Google']);
  assert.equal('modelIds' in veo[0], false);
  assert.equal(Object.isFrozen(veo), true);
  assert.equal(Object.isFrozen(veo[0]), true);
  assert.deepEqual(getAgentModelPromptingSources('unknown-model'), []);
});

test('latest Seedream prompting sources retain their exact version, official guide and reviewed date', () => {
  for (const [modelId, sourceId, url] of [
    ['seedream-5-5', 'byteplus-seedream-5-5-prompting', 'https://docs.byteplus.com/en/docs/modelark/seedream-5-5'],
    ['seedream-5-0-flash', 'byteplus-seedream-5-0-flash-prompting', 'https://docs.byteplus.com/en/docs/ModelArk/seedream-5-0-pro'],
  ]) {
    const record = listAgentModelPromptingSourceRecords().find(record => record.id === sourceId);
    assert.ok(record);
    assert.deepEqual(record.modelIds, [modelId]);
    assert.equal(record.url, url);
    assert.equal(record.provider, 'BytePlus');
    assert.equal(record.reviewedAt, '2026-11-13');
    assert.deepEqual(record.modes, ['t2i', 'i2i']);
    const sources = getAgentModelPromptingSources(modelId);
    assert.equal(sources.length, 1);
    assert.equal(sources[0].id, sourceId);
    assert.equal(sources[0].kind, 'official_provider');
    assert.ok(Object.isFrozen(sources[0]));
  }
});

test('Wan prompting uses the exact frozen Task 1 owner URL, never a distributor URL', () => {
  const wan = listAgentModelPromptingSourceRecords().find((record) =>
    record.modelIds.includes('wan-3'));
  assert.ok(wan);
  assert.equal(
    wan.url,
    'https://docs.modelstudio.console.alibabacloud.com/en/model-studio/wan3-video-generation-guide',
  );
  assert.equal(new URL(wan.url).hostname, 'docs.modelstudio.console.alibabacloud.com');
});

test('prompting-source parser fails closed for unknown fields, models, modes, and domains', () => {
  const inheritedUnknownField = Object.assign(
    Object.create({ unsupported: true }),
    validRecord(),
  );
  const mutations: Array<[string, unknown]> = [
    ['unknown field', [{ ...validRecord(), unsupported: true }]],
    ['inherited unknown field', [inheritedUnknownField]],
    ['unknown model', [{ ...validRecord(), modelIds: ['unknown-model'] }]],
    ['unknown mode', [{ ...validRecord(), modes: ['storyboard'] }]],
    ['unreviewed domain', [{ ...validRecord(), url: 'https://example.com/prompting' }]],
    ['Fal distributor domain', [{ ...validRecord(), url: 'https://fal.ai/models/veo' }]],
    ['insecure URL', [{ ...validRecord(), url: 'http://cloud.google.com/prompting' }]],
    ['duplicate source ID', [validRecord(), validRecord()]],
    ['duplicate model', [{ ...validRecord(), modelIds: ['veo-3-1', 'veo-3-1'] }]],
    ['invalid date', [{ ...validRecord(), reviewedAt: '2026-02-30' }]],
  ];

  for (const [description, input] of mutations) {
    assert.throws(
      () => parseAgentModelPromptingSources(input, knownEngineIds),
      undefined,
      description,
    );
  }

  assert.throws(() => parseAgentModelPromptingSources(
    [{ ...validRecord(), modes: ['ref2v'] }],
    knownEngineIds,
    new Map([['veo-3-1', new Set(['t2v', 'i2v'])]]),
  ));
});


test('Ray 3.2 prompting points to Agents per-mode guides while Ray 2 retains legacy docs', () => {
  const current = getAgentModelPromptingSources('luma-ray-3-2');
  assert.deepEqual(current.map(source => ({ url: source.url, modes: source.modes })), [
    { url: 'https://docs.agents.lumalabs.ai/guides/videos/generation/', modes: ['t2v', 'i2v'] },
    { url: 'https://docs.agents.lumalabs.ai/guides/videos/editing/', modes: ['v2v'] },
    { url: 'https://docs.agents.lumalabs.ai/guides/videos/reframing/', modes: ['reframe'] },
  ]);
  assert.equal(getAgentModelPromptingSources('lumaRay2')[0]?.url, 'https://docs.lumalabs.ai/docs/video-generation');
});
