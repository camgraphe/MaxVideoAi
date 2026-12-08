import assert from 'node:assert/strict';
import test from 'node:test';
import { validateAudioGenerateRequest } from '../frontend/src/server/audio/audio-generate-validation';
import { generateSoundDesignTrack } from '../frontend/src/server/audio/providers/sound-design';
import { buildAudioVendorCostFacts } from '../frontend/src/lib/audio-generation';
import { listAudioCapabilities, listMcpAudioCapabilities } from '../frontend/src/server/agent-api/audio-capabilities';
import { assertExpectedAudioQuote, audioQuoteInputKey, prepareAudioRun } from '../frontend/src/server/audio/prepare-audio';
import { buildAudioRunReservation } from '../frontend/src/server/audio/audio-run-reservation';
import { audioDispatchExecutionHash, validateAudioDispatchExecution } from '../frontend/src/server/audio/dispatch-integrity';
import { buildAudioQuotePricingSnapshot } from '../frontend/src/server/agent-api/audio-quote-snapshot';
import { hashCanonicalAudioRequest, normalizeAudioGenerationRequest } from '../frontend/src/server/agent-api/audio-normalization';
import type { McpGenerationQuote } from '../frontend/src/server/agent-api/quote-repository';

const video = 'https://example.com/input.mp4?signature=fixture';
const silence = 'https://example.com/media/opaque-audio-id';
const speech = 'https://example.com/media/source-speech.wav';
const oldTextModel = 'fal-ai/mmaudio-v2/text-to-audio';
const oldVideoModel = 'mirelo-ai/sfx-v1.5/video-to-audio';
const textModel = 'elevenlabs/sound-effects/v3';
const videoModel = 'mirelo-ai/sfx2.0/video-to-audio';
const standard = { durationSec: 8, mood: 'epic' as const, intensity: 'standard' as const, prompt: 'Waves' };

test('standalone SFX validates text-only input and its provider duration before charging', () => {
  for (const durationSec of [3, 8, 30]) {
    const request = validateAudioGenerateRequest({ pack: 'sfx_only', prompt: 'Waves against a wooden pier', durationSec });
    assert.equal(request.sourceVideoUrl, null);
    assert.equal(request.musicEnabled, false);
    assert.equal(request.durationSec, durationSec);
    const facts = buildAudioVendorCostFacts({ pack: request.pack, durationSec: request.durationSec! });
    assert.equal(facts.components.length, 1);
    assert.equal(facts.components[0].model, textModel);
    assert.equal(facts.vendorSubtotalCents, durationSec * 0.2);
  }
  for (const extra of [{ durationSec: 31 }, { durationSec: 2 }, { sourceVideoUrl: video }, { sourceJobId: 'job-1' }, { musicEnabled: true }]) {
    assert.throws(() => validateAudioGenerateRequest({ pack: 'sfx_only', prompt: 'Waves', durationSec: 8, ...extra }));
  }
  assert.throws(() => buildAudioVendorCostFacts({ pack: 'sfx_only', durationSec: 31 }));
});

test('standalone SFX sends the exact description and quoted duration to ElevenLabs', async () => {
  const calls: Array<{ model: string; input: Record<string, unknown> }> = [];
  const output = await generateSoundDesignTrack(standard, {
    subscribe: async (model, input) => {
      calls.push({ model, input });
      return { data: { audio: { url: 'https://example.com/output.mp3' } }, requestId: 'text-request' };
    },
  });
  assert.deepEqual(calls, [{ model: textModel, input: {
    text: 'Waves', duration_seconds: 8, prompt_influence: 0.7, loop: false, output_format: 'mp3_44100_128',
  } }]);
  assert.equal(output.model, textModel);
  assert.equal(output.requestId, 'text-request');
});

test('Mirelo uses one WAV of effects for the signed video and reads only the effects slot', async () => {
  const calls: Array<{ model: string; input: Record<string, unknown> }> = [];
  const output = await generateSoundDesignTrack({ ...standard, sourceVideoUrl: video }, {
    subscribe: async (model, input) => {
      calls.push({ model, input });
      return { data: { model: 'sfx-2.0', audio: [{ url: silence }], speech: { audio: { url: speech } } }, requestId: 'video-request' };
    },
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].model, videoModel);
  assert.equal(calls[0].input.video_url, video);
  assert.equal(calls[0].input.duration, 8);
  assert.equal(calls[0].input.text_prompt, 'Waves');
  assert.equal(calls[0].input.num_samples, 1);
  assert.equal(calls[0].input.preserve_speech, false);
  assert.equal(calls[0].input.return_speech, false);
  assert.equal(calls[0].input.upload_audio_format, 'wav');
  assert.equal(calls[0].input.negative_prompt, 'music, dialogue, singing');
  assert.equal(output.url, silence);
  assert.equal(output.requestId, 'video-request');
});

test('Mirelo uses mood and intensity when there is no user description', async () => {
  await generateSoundDesignTrack({ ...standard, sourceVideoUrl: video, prompt: ' ', mood: 'documentary', intensity: 'subtle' }, {
    subscribe: async (_model, input) => {
      assert.match(String(input.text_prompt), /naturalistic.*restrained/);
      return { data: { audio: [{ url: silence }] } };
    },
  });
});

test('a provider failure or a Mirelo response containing speech alone cannot switch models or complete', async () => {
  const attempted: string[] = [];
  await assert.rejects(generateSoundDesignTrack(standard, {
    subscribe: async (model) => { attempted.push(model); throw new Error('fixture failure'); },
  }));
  await assert.rejects(generateSoundDesignTrack({ ...standard, sourceVideoUrl: video }, {
    subscribe: async (model) => {
      attempted.push(model);
      return { data: { model: 'sfx-2.0', audio: [], speech: { audio: { url: speech } } } };
    },
  }));
  assert.deepEqual(attempted, [textModel, videoModel]);
});

test('already reserved legacy work can use its exact provider and original payload', async () => {
  const calls: Array<{ model: string; input: Record<string, unknown> }> = [];
  const subscribe: NonNullable<Parameters<typeof generateSoundDesignTrack>[1]>['subscribe'] = async (model, input) => {
    calls.push({ model, input });
    return { data: { audio: [{ url: 'https://example.com/existing.wav' }] } };
  };
  await generateSoundDesignTrack({ ...standard, model: oldTextModel }, { subscribe });
  await generateSoundDesignTrack({ ...standard, model: oldVideoModel, sourceVideoUrl: video }, { subscribe });
  assert.deepEqual(calls.map(call => call.model), [oldTextModel, oldVideoModel]);
  assert.equal(calls[0].input.duration, 8);
  assert.match(String(calls[0].input.prompt), /cinematic impacts/);
  assert.equal(calls[1].input.num_samples, 2);
});

test('Audio, Studio and extended MCP advertise the exact quoteable SFX models and ElevenLabs text limit', async () => {
  const env = { FAL_API_KEY: 'test-key', MCP_AUDIO_EXTENDED_ENABLED: 'true', MCP_AUDIO_EXECUTION_MODE: 'site' };
  const full = listAudioCapabilities(env);
  const extended = listMcpAudioCapabilities(env);
  for (const catalog of [full, extended]) {
    const text = catalog.modes.find(mode => mode.mode === 'sfx_only')!;
    const cinematic = catalog.modes.find(mode => mode.mode === 'cinematic')!;
    assert.deepEqual(text.variants[0].models, [{ id: textModel, name: 'ElevenLabs SFX v3' }]);
    assert.equal(text.prompt.maxChars, 450);
    assert.equal(text.variants[0].available, true);
    assert.equal(cinematic.variants.find(variant => variant.settings.musicEnabled === false)?.models[0].id, videoModel);
    assert.equal(cinematic.references.sourceVideo, 'required');
    assert.equal(cinematic.duration.maxSeconds, 10);
    assert.notEqual(catalog.pricingPolicyRevision, 'tripled-rounded-2026-09-08');
  }
  const pricingPolicy = { loadOverrides: async () => ({ status: 'loaded' as const, rules: [], routingRules: [] }) };
  const source = { pack: 'sfx_only' as const, durationSec: 8 };
  const prepared = await prepareAudioRun({ ...source, prompt: 'x'.repeat(450) }, 'owner', { pricingPolicy });
  assert.equal(prepared.pricingSnapshot.totalCents, 5);
  const expected = { inputKey: audioQuoteInputKey('owner', prepared.normalized, 8), totalCents: 5, currency: 'USD', expiresAt: 100_000 };
  assert.throws(() => assertExpectedAudioQuote(expected, { inputKey: prepared.inputKey, pricing: prepared.pricingSnapshot }, 0), { code: 'audio_quote_stale' });
  await assert.rejects(() => prepareAudioRun({ ...source, prompt: 'x'.repeat(451) }, 'owner', { pricingPolicy }), { code: 'prompt_too_long' });
});


test('a queued MMAudio reservation keeps its historical prompt, original quote key and provider', async () => {
  const request = normalizeAudioGenerationRequest({
    schemaVersion: 1, surface: 'audio', engineId: 'audio-sfx-only', mode: 'sfx_only',
    prompt: 'A slow and distant harbor swell. '.repeat(22), settings: { durationSec: 8 }, references: [], outputCount: 1,
  });
  assert.ok(request.prompt.length > 450);
  const userId = 'legacy-owner';
  const requestHash = hashCanonicalAudioRequest(request);
  const prepared = await prepareAudioRun({ pack: 'sfx_only', prompt: 'Harbor swell', durationSec: 8 }, userId, {
    pricingPolicy: { loadOverrides: async () => ({ status: 'loaded', rules: [], routingRules: [] }) },
  });
  prepared.normalized.prompt = request.prompt;
  prepared.packConfig = { ...prepared.packConfig, description: 'Standalone sound effects and ambience from a text prompt with MMAudio V2.' };
  const costs = buildAudioVendorCostFacts({ pack: 'sfx_only', durationSec: 8, historicalSoundDesign: true });
  assert.equal(costs.vendorSubtotalCents, 0.8);
  assert.equal(costs.components[0]?.model, oldTextModel);
  const pricing = prepared.pricingSnapshot;
  pricing.base = { ...pricing.base, rate: 0.001, amountCents: 0.8 };
  pricing.vendorShareCents = 1;
  pricing.platformFeeCents = 4;
  pricing.margin.amountCents = 4;
  pricing.meta = { ...pricing.meta, vendorCostCents: 0.8, vendorCostComponents: costs.components };
  prepared.inputKey = audioQuoteInputKey(userId, prepared.normalized, prepared.durationSec);

  const reservation = buildAudioRunReservation(prepared, userId);
  const execution = JSON.parse(JSON.stringify(reservation.execution)) as typeof reservation.execution;
  const now = new Date();
  const quote: McpGenerationQuote<typeof request> = {
    quoteId: '00000000-0000-4000-8000-000000000001', userId, oauthClientId: 'fixture-client', authOrigin: 'oauth',
    studioProjectId: null, request, requestHash, catalogRevision: 'legacy', fundingMode: 'wallet', trialFunding: null,
    pricingSnapshot: buildAudioQuotePricingSnapshot({ requestHash, references: [], prepared }),
    priceCents: 5, currency: 'USD', state: 'claimed', jobId: execution.jobId,
    expiresAt: now, claimedAt: now, createdAt: now, updatedAt: now,
  };
  const restored = validateAudioDispatchExecution({
    execution, executionHash: audioDispatchExecutionHash(execution), quote, quoteId: quote.quoteId,
    userId, jobId: execution.jobId, requestHash, references: [],
  });
  assert.equal(restored.prepared.normalized.prompt, request.prompt);
  assert.equal(restored.prepared.inputKey, prepared.inputKey);
  assert.equal(restored.prepared.pricingSnapshot.totalCents, 5);
});
