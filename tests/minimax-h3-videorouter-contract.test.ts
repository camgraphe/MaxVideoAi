import assert from 'node:assert/strict';
import test from 'node:test';
import { acceptedVideoRouterQuoteCheck } from './helpers/videorouter-estimate';
import { deriveGenerationAttachmentReferences } from '../frontend/app/api/generate/_lib/attachment-references';
import type { NormalizedAttachment } from '../frontend/app/api/generate/_lib/attachments';
import { validateExtraInputValues } from '../frontend/app/api/generate/_lib/extra-input-values';
import { buildFalRequestParts } from '../frontend/app/api/generate/_lib/fal-request';
import { buildGenerateRequestOptions } from '../frontend/app/api/generate/_lib/request-options';
import { KLING_V4_ENGINE } from '../frontend/src/config/fal-engines/kling-v4';
import { klingV4SandBaseProjection } from '../frontend/src/server/video-providers/videorouter/kling-v4';
import { MINIMAX_H3_ENGINE } from '../frontend/src/config/fal-engines/minimax-h3';
import type { GeneratePayload } from '../frontend/src/lib/fal-types';
import { buildPaidVideoRequestBody } from '../frontend/src/server/agent-api/paid-video-request-body';
import { createPinnedVideoRouterClient, VideoRouterSubmitError } from '../frontend/src/server/video-providers/videorouter/client';
import {
  MINIMAX_H3_WAVESPEED_MODEL, minimaxH3VideoRouterEnabled, minimaxH3WaveSpeedPlan,
  minimaxH3WaveSpeedProjection, minimaxH3WaveSpeedRequest,
} from '../frontend/src/server/video-providers/videorouter/minimax-h3';

const urls = ['https://media.maxvideoai.com/first.jpg', 'https://media.maxvideoai.com/second.jpg'];
const prompt = 'Match @image1, then turn toward @image2.';

function canonicalFalPayload(explicitExpansion = true, mode: 't2v' | 'i2v' | 'ref2v' = 'ref2v', engine = MINIMAX_H3_ENGINE) {
  const role = (index: number) => mode === 'i2v' ? (index ? 'last_frame' as const : 'first_frame' as const) : 'reference' as const;
  const resolvedReferences = (mode === 't2v' ? [] : urls).map((storageUrl, index) => ({
    role: role(index), slot: mode === 'ref2v' ? index + 1 : undefined, assetId: 'asset-' + index, mediaKind: 'image' as const, storageUrl,
    width: 800, height: 600, durationSec: null, mimeType: 'image/jpeg', sizeBytes: 1_500, originalName: index + '.jpg',
  }));
  const jobId = 'h3-quote';
  const body = buildPaidVideoRequestBody({ quoteId: jobId, engine, canonicalPricing: { membershipTier: 'member' }, resolvedReferences,
    request: {
      schemaVersion: 1, surface: 'video', engineId: engine.id, mode, prompt, outputCount: 1,
      references: resolvedReferences.map(({ assetId, role, slot }) => ({ kind: 'asset', assetId, role, slot })),
      settings: { durationSec: 15, ...(mode !== 'i2v' ? { aspectRatio: '21:9' } : {}), resolution: engine.id === 'kling-v4' ? '1080p' : '480P', ...(explicitExpansion ? { promptExpansionMode: 'balanced' } : {}) },
    },
  });
  const result = buildGenerateRequestOptions({ body, engine, mode, isBytePlusV1a: false });
  assert.ok(result.ok);
  const options = result.options;
  const attachments = body.inputs as NormalizedAttachment[];
  const refs = deriveGenerationAttachmentReferences({ engineId: engine.id, mode, inputSchema: engine.inputSchema, attachments,
    referenceImages: body.referenceImages, imageUrl: body.imageUrl, endImageUrl: body.endImageUrl });
  const extras = validateExtraInputValues({ engine, mode, rawExtraInputValues: options.rawExtraInputValues });
  assert.ok(extras.ok);
  return buildFalRequestParts({
    ...options, ...refs, attachments, engineId: engine.id, mode, jobId, localKey: null, needsImage: mode === 'i2v', needsFirstLastFrames: false,
    apiKey: body.apiKey, durationOption: options.rawDurationOption, resolution: options.effectiveResolution,
    fps: body.fps, cfgScale: body.cfgScale, extraInputValues: extras.values,
  }).falPayload;
}

const baseShape = { mode: 'ref2v', durationSec: 15, aspectRatio: '21:9', resolution: '480P', referenceImageCount: 2 };

test('H3 canonical paid requests preserve image order, resolution, native audio and expansion', () => {
  for (const explicit of [true, false]) {
    const payload = canonicalFalPayload(explicit);
    assert.equal(payload.resolution, '480P');
    assert.equal(payload.audio, undefined);
    assert.equal(payload.extraInputValues?.prompt_expansion_mode, explicit ? 'balanced' : undefined);
    const retained = JSON.parse(JSON.stringify(payload)) as GeneratePayload;
    const expected = { ...baseShape, prompt, promptExtend: true, urls, resolution: '480p' };
    assert.deepEqual(minimaxH3WaveSpeedProjection(payload), expected);
    assert.deepEqual(minimaxH3WaveSpeedProjection(retained), expected);
    assert.deepEqual(minimaxH3WaveSpeedProjection({ ...payload, audio: true, durationOption: '15', referenceImages: undefined }), expected);
    assert.deepEqual(minimaxH3WaveSpeedProjection({ ...payload, referenceImages: [...urls].reverse(), inputs: [...payload.inputs!].reverse() })?.urls,
      [...urls].reverse());
    const disabled = minimaxH3WaveSpeedProjection({ ...payload, extraInputValues: { prompt_expansion_mode: 'disabled' } })!;
    assert.equal(minimaxH3WaveSpeedRequest(disabled, urls, 0.6).body.prompt_extend, false);
  }
});

test('Kling text, frames and reference requests qualify from the canonical paid entry', () => {
  for (const mode of ['t2v','i2v','ref2v'] as const) {
    const payload = canonicalFalPayload(false, mode, KLING_V4_ENGINE);
    const actual = klingV4SandBaseProjection(payload);
    assert.ok(actual);
    assert.equal(actual.resolution, '1080p');
    assert.equal(actual.mode, mode);
    assert.deepEqual(actual.urls, mode === 't2v' ? [] : urls);
    assert.equal(actual.aspectRatio, mode === 'i2v' ? null : '21:9');
  }
});

test('every unqualified H3 input keeps the original Fal payload intact', () => {
  const payload = canonicalFalPayload();
  const [first, second] = payload.inputs!;
  const changes: Partial<GeneratePayload>[] = [
    { engineId: 'minimax-h3-max' }, { mode: 'i2v' }, { mode: 't2v' }, { operation: 'h3-recast' },
    { durationSec: 4 }, { durationOption: 14 }, { resolution: '2K' }, { aspectRatio: 'auto' }, { prompt: ' ' },
    { audio: false }, { seed: 0 }, { apiKey: 'fixture' }, { fps: 30 }, { imageUrl: urls[0] }, { endImageUrl: urls[0] },
    { videoUrl: 'https://example.com/motion.mp4' }, { audioUrl: 'https://example.com/audio.wav' },
    ...['fast', 'quality', '', null].map(mode => ({ extraInputValues: { prompt_expansion_mode: mode } })),
    { extraInputValues: { prompt_expansion_mode: 'balanced', seed: 0 } }, { extraInputValues: { generate_audio: true } },
    { referenceImages: [urls[0]] }, { referenceImages: [...urls].reverse() }, { referenceImages: [urls[0], urls[0], urls[1]] },
    { inputs: [first] }, { inputs: [first, second, first] }, { inputs: [second, first] },
    { inputs: [first, { ...second, kind: 'video' }] }, { inputs: [first, { ...second, kind: 'audio' }] },
    { inputs: [first, { ...second, slotId: 'image_url' }] }, { inputs: [first, { ...second, assetId: '  ' }] },
    { inputs: [first, { ...second, assetId: first.assetId }] }, { inputs: [first, { ...second, dataUrl: 'data:image/png;base64,AA' }] },
    { inputs: [first, { ...second, url: 'http://example.com/plain.jpg' }], referenceImages: undefined },
  ];
  for (const change of changes) {
    const variant = { ...payload, ...change };
    const before = structuredClone(variant);
    assert.equal(minimaxH3WaveSpeedProjection(variant), null, JSON.stringify(change));
    assert.deepEqual(variant, before);
  }
});

test('H3 ranks each image-only scenario against Fal including the extra image surcharge', () => {
  const payload = canonicalFalPayload();
  for (let durationSec = 5; durationSec <= 15; durationSec++) {
    for (let count = 1; count <= 9; count++) {
      const inputs = Array.from({ length: count }, (_, i) => ({ ...payload.inputs![0], url: 'https://media.example/' + i, assetId: String(i) }));
      for (const resolution of ['480P', '768p']) {
        for (const aspectRatio of ['21:9','16:9','4:3','1:1','3:4','9:16']) {
          const variant = { ...payload, durationSec, durationOption: String(durationSec), resolution, aspectRatio, inputs, referenceImages: inputs.map(i => i.url) };
          const shape = minimaxH3WaveSpeedProjection(variant)!;
          const plan = minimaxH3WaveSpeedPlan(shape, 3_000_000)!;
          const host = durationSec * (resolution === '480P' ? 41_000 : 82_000);
          const fal = durationSec * (resolution === '480P' ? 50_000 : 60_000) + Math.max(0, count - 5) * 80_000;
          assert.equal(plan.baselineMicros, fal);
          assert.deepEqual(plan.candidates.map(c => c.costMicros), [host, fal]);
          assert.deepEqual(plan.order, host < fal ? ['videorouter','fal'] : ['fal']);
        }
      }
    }
  }
  assert.deepEqual(minimaxH3WaveSpeedPlan(baseShape, 615_000)!.order, ['videorouter']);
  assert.deepEqual(minimaxH3WaveSpeedPlan(baseShape, 614_999)!.order, []);
  assert.equal(minimaxH3WaveSpeedPlan({ ...baseShape, referenceImageCount: 10 }, 1_000_000), null);
});

test('only the active promotion can qualify a free account quote when the regular fee loses', () => {
  const shape = { ...baseShape, durationSec: 11, resolution: '768P', referenceImageCount: 8 };
  const inWindow = Date.parse('2026-11-28T22:00:00Z');
  assert.deepEqual(minimaxH3WaveSpeedPlan(shape, 1_000_000)!.order, ['fal']);
  const active = minimaxH3WaveSpeedPlan(shape, 1_000_000, inWindow)!;
  assert.equal(active.baselineMicros, 900_000);
  assert.equal(active.candidates[0].costMicros, 891_000);
  assert.match(active.candidates[0].tariff, /promotional fee requires an account quote/);
  assert.deepEqual(active.order, ['videorouter','fal']);
  assert.deepEqual(minimaxH3WaveSpeedPlan(shape, 890_999, inWindow)!.order, []);
  assert.deepEqual(minimaxH3WaveSpeedPlan(shape, 1_000_000, Date.parse('2026-12-09T08:00:00Z'))!.order, ['fal']);
  assert.match(minimaxH3WaveSpeedPlan(baseShape, 1_000_000, inWindow)!.candidates[0].tariff, /standard/);
});

test('H3 text and first/last frames have distinct transport and preserve named roles', () => {
  const payload = { ...canonicalFalPayload(), referenceImages: undefined, inputs: undefined };
  const text = minimaxH3WaveSpeedProjection(canonicalFalPayload(true, 't2v'))!;
  assert.equal(minimaxH3WaveSpeedRequest(text, [], 1).body.input_references, undefined);
  const [first, second] = canonicalFalPayload().inputs!;
  const input = { ...payload, mode: 'i2v', aspectRatio: undefined, shotType: 'customize' as const,
    imageUrl: first.url, endImageUrl: second.url, inputs: [{ ...second, slotId: 'end_image_url' }, { ...first, slotId: 'image_url' }] };
  const frame = minimaxH3WaveSpeedProjection(canonicalFalPayload(true, 'i2v'))!;
  assert.deepEqual(minimaxH3WaveSpeedProjection(input), frame);
  assert.deepEqual(frame.urls, urls);
  assert.equal(frame.referenceImageCount, 0);
  const body = minimaxH3WaveSpeedRequest(frame, ['signed-start', 'signed-end'], 1).body;
  assert.equal(body.start_image_url, 'signed-start');
  assert.equal(body.end_image_url, 'signed-end');
  assert.equal(body.aspect_ratio, undefined);
  assert.equal(body.input_references, undefined);
  assert.equal(minimaxH3WaveSpeedProjection({ ...input, imageUrl: second.url }), null);
});

test('H3 pins WaveSpeed for both estimate and submission under the exact purchase ceiling', async () => {
  const projection = minimaxH3WaveSpeedProjection(canonicalFalPayload())!;
  const request = minimaxH3WaveSpeedRequest(projection, urls, 0.615);
  assert.equal(MINIMAX_H3_WAVESPEED_MODEL, 'minimax/h3/wavespeed');
  assert.equal(request.hostModel, 'wavespeed/minimax-h3-native');
  assert.deepEqual(request.body, {
    model: 'minimax/h3/wavespeed', provider: { only: ['wavespeed'], allow_fallbacks: false }, duration_secs: 15,
    strict_duration: true, resolution: '480p', aspect_ratio: '21:9', prompt, prompt_extend: true,
    input_references: urls.map(url => ({ type: 'image_url', image_url: { url } })),
  });
  for (const maximum of [0.6075, 0.615001]) {
    const paths: string[] = [];
    const client = createPinnedVideoRouterClient('offline', async (url, init) => {
      const path = new URL(String(url)).pathname;
      paths.push(path);
      const body = JSON.parse(String(init?.body));
      if (path === '/v1/pricing/estimate') {
        assert.deepEqual(body, { ...request.body, type: 'video' });
        return Response.json({ object: 'pricing.estimate', type: 'video', model: request.hostModel, currency: 'USD',
          estimated_cost_usd: 0.6075, max_cost_usd: maximum,
          request_check: acceptedVideoRouterQuoteCheck(request.hostModel, 15, '480p'),
          assumptions: { duration_secs: 15, resolution: '480p', aspect_ratio: '21:9', reference_images: 2 },
        });
      }
      return Response.json({ id: 'video:fixture' });
    });
    if (maximum <= request.maximumUsd) {
      assert.equal((await client.createVideo(request)).providerJobId, 'video:fixture');
      assert.deepEqual(paths, ['/v1/pricing/estimate', '/v1/videos']);
    } else {
      await assert.rejects(client.createVideo(request), error => error instanceof VideoRouterSubmitError && error.outcome === 'refused');
      assert.deepEqual(paths, ['/v1/pricing/estimate']);
    }
  }
});

test('H3 canary requires an explicit public setting and a configured VideoRouter key', () => {
  const previousKey = process.env.VIDEOROUTER_API_KEY;
  const previousFlag = process.env.MINIMAX_H3_VIDEOROUTER_CANARY;
  try {
    process.env.VIDEOROUTER_API_KEY = 'offline';
    for (const flag of ['', '1', 'admin', 'public']) {
      process.env.MINIMAX_H3_VIDEOROUTER_CANARY = flag;
      assert.equal(minimaxH3VideoRouterEnabled(), flag === 'public');
    }
    process.env.VIDEOROUTER_API_KEY = ' ';
    assert.equal(minimaxH3VideoRouterEnabled(), false);
  } finally {
    if (previousKey === undefined) delete process.env.VIDEOROUTER_API_KEY;
    else process.env.VIDEOROUTER_API_KEY = previousKey;
    if (previousFlag === undefined) delete process.env.MINIMAX_H3_VIDEOROUTER_CANARY;
    else process.env.MINIMAX_H3_VIDEOROUTER_CANARY = previousFlag;
  }
});
