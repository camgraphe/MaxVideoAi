import assert from 'node:assert/strict';
import test from 'node:test';

import { getFalEngineById, listFalEngines } from '../frontend/src/config/falEngines';
import { resolvePublicModelScenario } from '../frontend/server/pricing/quote-public-model-scenario';
import { resolveCurrentModelPublicOffer } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/current-model-public-offer';

test('model offer uses the current exact customer quote for its visible and structured amount', async () => {
  const entry = getFalEngineById('veo-3-1')!;
  assert.equal(entry.lifecycle, 'current');
  assert.equal(entry.surfaces.app.enabled, true);
  const offer = await resolveCurrentModelPublicOffer(entry, entry.engine, async (input) => {
    assert.equal(input.modelId, entry.id);
    return { status: 'exact', amountCents: 1234, currency: 'USD', revision: 'r1', scenarioLabel: 'current' };
  });
  assert.equal(offer?.amountCents, 1234);
  assert.equal(offer?.currency, 'USD');
  assert.equal(offer?.scenario.mode, 't2v');
});

test('the public offer uses the locked text-to-video resolution and only an exact quote', async () => {
  const entry = getFalEngineById('kling-2-5-turbo')!;
  const offer = await resolveCurrentModelPublicOffer(entry, entry.engine, async input => {
    assert.equal(input.mode, 't2v');
    assert.equal(input.resolution, '1080p');
    assert.equal(input.durationSec, 5);
    assert.equal(input.audio, false);
    assert.ok(resolvePublicModelScenario(input));
    assert.equal(resolvePublicModelScenario({ ...input, resolution: '720p' }), null);
    return { status: 'exact', amountCents: 123, currency: 'USD', revision: 'r2', scenarioLabel: 'current' };
  });
  assert.equal(offer?.scenario.resolution, '1080p');
  assert.equal(offer?.amountCents, 123);
  const unavailable = await resolveCurrentModelPublicOffer(entry, entry.engine, async () => ({ status: 'unavailable' }));
  assert.equal(unavailable, null);
});

test('each published model offer sent for a quote describes a supported scenario', async () => {
  for (const entry of listFalEngines()) {
    if (!entry.surfaces.app.enabled || !entry.surfaces.modelPage.indexable) continue;
    await resolveCurrentModelPublicOffer(entry, entry.engine, async input => {
      assert.ok(resolvePublicModelScenario(input), `${entry.id} ${input.mode} ${input.resolution}`);
      return { status: 'unavailable' };
    });
  }
});

test('model offer omits unavailable and retired prices instead of showing a stale number', async () => {
  const entry = getFalEngineById('veo-3-1')!;
  let calls = 0;
  const unavailable = await resolveCurrentModelPublicOffer(entry, entry.engine,
    async () => { calls++; return { status: 'unavailable' }; });
  assert.equal(calls, 1, 'a current published model must consult current pricing');
  assert.equal(unavailable, null);
  for (const modelId of ['seedance-1-5-pro', 'pika-text-to-video']) {
    const retired = getFalEngineById(modelId)!;
    assert.equal(retired.surfaces.app.enabled, false);
    assert.equal(await resolveCurrentModelPublicOffer(retired, retired.engine,
      async () => { throw new Error(`${modelId} must not be quoted after retirement`); }), null);
  }
});
