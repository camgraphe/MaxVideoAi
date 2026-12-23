import assert from 'node:assert/strict';
import test from 'node:test';
import { currentAudioExamples, EXAMPLE_SCRIPT } from '../frontend/app/(localized)/[locale]/(marketing)/pricing/_lib/current-audio-pricing';
import { buildCurrentOtherPricing, createCurrentOtherPricingDependencies } from '../frontend/app/(localized)/[locale]/(marketing)/pricing/_lib/current-other-pricing';
import { buildPricingHubData } from '../frontend/app/(localized)/[locale]/(marketing)/pricing/_lib/pricingHubData';
import { buildCurrentPricingHubData } from '../frontend/app/(localized)/[locale]/(marketing)/pricing/_lib/currentPricingHubData';
import { getPricingHubCopy } from '../frontend/app/(localized)/[locale]/(marketing)/pricing/_lib/pricingHubCopy';
import { quotePublicAudioPricingSnapshot } from '../frontend/src/lib/pricing-public-quote';
import { newAudioDraft, buildAudioCreationRequest } from '../frontend/src/lib/audio-creation';
import { estimateVoiceScriptDurationSec } from '../frontend/src/lib/audio-generation';
import { prepareAudioRun } from '../frontend/src/server/audio/prepare-audio';
import { computeCurrentAudioSnapshot } from '../frontend/server/pricing/quote-public';
import { createScopedPublicPolicyLoader } from '../frontend/server/pricing/scoped-public-policy';

test('public Audio examples match both composer recipes and the actual server quote for each standalone workflow', async () => {
  assert.equal(EXAMPLE_SCRIPT.split(/\s+/).length, 75);
  assert.equal(Array.from(EXAMPLE_SCRIPT).length, 400);
  assert.equal(estimateVoiceScriptDurationSec(EXAMPLE_SCRIPT), 30);
  for (const music of ['lyria-3.5', 'lyria-4'] as const) {
    const cases = currentAudioExamples('en', music);
    assert.deepEqual(cases.map(row => row.intent), ['voice', 'voice', 'music', 'song', 'sfx', 'ambience', 'video', 'video']);
    assert.equal(new Set(cases.map(row => row.anchorId)).size, 8);
    assert.deepEqual(cases.map(row => row.href), [
      '/app/audio?intent=voice', '/app/audio?intent=voice#audio-voice-reference', '/app/audio?intent=music',
      '/app/audio?intent=song', '/app/audio?intent=sfx', '/app/audio?intent=ambience',
      '/app/audio?intent=video', '/app/audio?intent=video#audio-video-voice',
    ]);
    assert.deepEqual(cases.slice(-2).map(row => row.quotes), [null, null], 'source-backed packs require a measured source');
    const pricingPolicy = { loadOverrides: async () => ({ status: 'loaded' as const, rules: [], routingRules: [] }) };
    for (const row of cases) {
      if (!row.quotes || row.intent === 'video') continue;
      for (const input of [row.quotes.quality, row.quotes.eco]) {
        const draft = newAudioDraft(row.intent, music);
        const body = buildAudioCreationRequest(row.intent, {
          ...draft, prompt: 'Rattling percussion with a distant thunder roll', lyrics: 'We run through the storm, we ride into the night',
          script: EXAMPLE_SCRIPT, musicModel: input.musicModel ?? draft.musicModel, soundModel: input.soundModel,
          voiceModel: input.voiceModel ?? draft.voiceModel,
          reference: input.voiceMode === 'clone' ? { name: 'voice.wav', url: 'https://example.test/voice.wav' } : null,
        }, 'en');
        const run = await prepareAudioRun(body, 'owner', { pricingPolicy, inspectVoiceSample: async () => 10 });
        assert.equal(input.durationSec, run.durationSec);
        assert.equal(input.voiceSampleSeconds, run.voiceSampleSeconds);
        assert.equal(quotePublicAudioPricingSnapshot(input).totalCents, run.pricingSnapshot.totalCents, row.id);
        assert.equal((await computeCurrentAudioSnapshot(input, pricingPolicy.loadOverrides)).totalCents, run.pricingSnapshot.totalCents, row.id);
      }
    }
  }
});

test('public Audio checks provider configuration before quoting and shares policy reads only within one render', async () => {
  let reads = 0;
  const loader = createScopedPublicPolicyLoader(async () => {
    reads++;
    return { status: 'loaded', rules: [], routingRules: [] };
  });
  const missing = createCurrentOtherPricingDependencies({}, loader);
  const local = createCurrentOtherPricingDependencies({ FAL_KEY: 'test' }, loader);
  const direct = createCurrentOtherPricingDependencies({ GOOGLE_LYRIA_API_KEY: 'test' }, loader);
  const cases = currentAudioExamples('en', 'lyria-3.5');
  for (const row of cases) {
    if (!row.quotes) continue;
    for (const input of [row.quotes.quality, row.quotes.eco]) await assert.rejects(missing.audio(input), /unavailable/);
  }
  assert.equal(reads, 0);
  assert.equal(local.qualityMusicModel, 'lyria-3.5');
  assert.equal(direct.qualityMusicModel, 'lyria-4');
  const falAccount = createCurrentOtherPricingDependencies({ FAL_DIRECT_KEY: 'test-direct' }, loader);
  const reference = cases.find(row => row.id === 'audio-voice-clone')!.quotes!;
  assert.deepEqual(await falAccount.audio(reference.quality), await local.audio(reference.quality));
  const defaults = buildPricingHubData('en').otherSurfaces;
  const data = await buildCurrentOtherPricing({ ...defaults, toolRows: [] }, 'en', { audio: local.audio, product: local.product });
  const music = data.audioRows.find(row => row.intent === 'music')!;
  assert.match(music.quality, /^\$/);
  assert.equal(music.eco, 'Unavailable');
  for (const locale of ['en', 'fr', 'es'] as const) {
    const noAccess = await buildCurrentOtherPricing({ ...defaults, toolRows: [] }, locale, { audio: missing.audio, product: missing.product });
    const copy = getPricingHubCopy(locale);
    for (const row of noAccess.audioRows) {
      const expected = row.intent === 'video' ? copy.liveQuote : copy.otherSurfaces.audioColumns.unavailable;
      assert.deepEqual([row.quality, row.eco], [expected, expected]);
    }
  }
  assert.equal(reads, 1);
  await assert.rejects(computeCurrentAudioSnapshot(cases[0].quotes!.quality,
    async () => ({ status: 'unavailable', rules: [], errorCode: 'pricing_rules_query_failed' })), /UNAVAILABLE/);
});

test('the 30-second popular check uses the exact Quality example and never falls back to the historical Seed rate', async () => {
  for (const locale of ['en', 'fr', 'es'] as const) for (const fail of [true, false]) {
    const data = await buildCurrentPricingHubData(locale, async () => ({ status: 'unavailable' }), {
      audio: async input => {
        if (fail && input.voiceModel === 'eleven-v4') throw new Error('Unavailable');
        return { totalCents: input.voiceModel === 'eleven-v4' ? 753 : 246, currency: 'USD' };
      },
      product: async () => ({ totalCents: 543, currency: 'USD' }),
    }, async () => []);
    const row = data.otherSurfaces.audioRows[0];
    const card = data.popularChecks.find(card => card.id === '30s-voice-over')!;
    assert.equal(card.price, row.quality);
    assert.ok(card.engine.includes('400'));
    if (fail) assert.equal(card.price, getPricingHubCopy(locale).liveQuote);
    else assert.match(card.price, /7[.,]53/);
    assert.match(row.eco, /2[.,]46/);
    assert.doesNotMatch(JSON.stringify(data.otherSurfaces.audioRows), /Seed Audio 1\.0|30s-voice-over|\.wav|At first light/);
  }
});

test('the public comparison makes no savings claim for a more expensive alternative', async () => {
  const data = await buildCurrentOtherPricing(buildPricingHubData('fr').otherSurfaces, 'fr', {
    audio: async input => ({ totalCents: input.voiceModel === 'eleven-v4-turbo' ? 77 : 50, currency: 'USD' }),
    product: async () => ({ totalCents: 543, currency: 'USD' }),
  });
  assert.equal(data.audioRows[0].alternativeHigher, true);
  assert.equal(data.audioRows[1].alternativeHigher, false);
  assert.match(data.audioRows[0].eco, /0,77/);
});
