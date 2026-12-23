import assert from 'node:assert/strict';
import test from 'node:test';
import { recastHarness } from './helpers/character-recast-harness';
import { matchRecastScenario } from '../frontend/server/character-studio/recast-method';
import { recastSettings } from '../frontend/server/character-studio/recast-request';
import { readRecastPublicPrice } from '../frontend/server/character-studio/recast-public-price';
import { POST as estimate } from '../frontend/app/api/tools/character-studio/recast/estimate/route';

test('Recast matched take binds exact measured media, product price and one authorized charge', async (t) => {
  const f = await recastHarness(t, { longTake: true });
  const input = {
    video: f.video, audio: f.audio, product: f.id(1), seconds: 7.5,
    method: 'match', aspectRatio: 'auto', dialogue: 'Right here.',
  };
  const draft = { ...f.input, ...input };
  for (const invalid of [
    { seconds: 8 }, { video: undefined }, { method: 'direct' }, { method: 'arbitrary' },
    { engineId: 'happywan' }, { aspectRatio: '9:16' },
    { audio: { ...input.audio, range: { startSec: 0, endSec: 1.99 } } },
  ]) assert.equal(recastSettings.safeParse({ ...draft, ...invalid }).success, false);
  for (const resolution of ['480p', '720p', '1080p']) {
    const quote = await f.prepare({ ...input, resolution });
    const scenario = matchRecastScenario(7.5, resolution, true, true);
    const rate = await readRecastPublicPrice(scenario);
    assert.equal(rate.status, 'exact');
    if (rate.status !== 'exact') throw new Error('Missing product quote');
    const api = await estimate(new Request('https://local.test/api/tools/character-studio/recast/estimate', {
      method: 'POST', body: JSON.stringify({ method: 'match', mode: 'v2v', sourceSeconds: 7.5,
        seconds: 7.5, audio: true, resolution, product: true }),
    }));
    assert.equal((await api.json()).amountCents, rate.amountCents);
    assert.equal(quote.amountCents, rate.amountCents);
    assert.equal(quote.sourceSeconds, 7.5);
    assert.equal(quote.audioSeconds, 5.25);
    const { request_json: request, pricing_snapshot: snapshot } = (await f.pg.pool.query(
      'SELECT request_json, pricing_snapshot FROM mcp_generation_quotes WHERE quote_id=$1', [quote.quoteId]
    )).rows[0];
    assert.equal(request.engineId, 'happywan');
    assert.equal(request.mode, 'v2v');
    assert.equal(request.settings.durationSec, undefined);
    assert.equal(request.settings.aspectRatio, undefined);
    assert.equal(request.settings.audio, true);
    assert.equal(request.settings.resolution, resolution);
    for (const cue of ['Video 1', 'Image 1', 'Image 2', 'Audio 1', 'Right here.']) assert.ok(request.prompt.includes(cue));
    assert.deepEqual(request.references.filter((ref: { role: string }) => ref.role === 'reference')
      .map((ref: { assetId: string }) => ref.assetId), [f.id(9), f.id(1), f.id(5)]);
    const stored = snapshot.canonicalPricing;
    assert.equal(stored.meta.customerProduct, 'character-recast');
    assert.equal(stored.meta.recastEngineId, 'happywan');
    assert.equal(stored.meta.providerCostMultiplier, 2);
    assert.equal(stored.meta.ruleId, 'recast-test-policy');
    assert.ok(stored.meta.providerCostExactCents > 0);
    assert.equal((await f.receipts(quote.quoteId)).length, 0);
    await f.confirm(quote);
    await f.confirm(quote);
    const receipts = await f.receipts(quote.quoteId);
    assert.equal(receipts.length, 1);
    assert.equal(receipts[0].amount_cents, rate.amountCents);
    assert.deepEqual(receipts[0].pricing_snapshot, stored);
    assert.equal(f.provider.calls(quote.quoteId), 1);
  }
  assert.ok(f.probe.videoReads >= 6 && f.probe.audioReads >= 6);
  const longTake = { ...input, video: { assetId: f.id(8), range: { startSec: 1, endSec: 45.5 } }, seconds: 44.5 };
  f.probe.videoSeconds = 44.5;
  const longQuote = await f.prepare(longTake);
  assert.equal(longQuote.sourceSeconds, 44.5);
  const api = await estimate(new Request('https://local.test/api/tools/character-studio/recast/estimate', {
    method: 'POST', body: JSON.stringify({ method: 'match', mode: 'v2v', sourceSeconds: 44.5,
      seconds: 44.5, audio: true, resolution: f.input.resolution, product: true }),
  }));
  assert.equal((await api.json()).amountCents, longQuote.amountCents);
  await f.confirm(longQuote);
  const longReceipts = await f.receipts(longQuote.quoteId);
  assert.equal(longReceipts.length, 1);
  assert.equal(longReceipts[0].amount_cents, longQuote.amountCents);
  f.probe.videoSeconds = 7.5;
  const changed = await f.prepare(input);
  f.probe.videoSeconds = 7.2;
  await assert.rejects(f.confirm(changed));
  assert.equal((await f.receipts(changed.quoteId)).length, 0);
  assert.equal(f.provider.calls(changed.quoteId), 0);
  f.probe.videoSeconds = 7.5;
  f.probe.fps = 20;
  await assert.rejects(f.prepare(input));
});
