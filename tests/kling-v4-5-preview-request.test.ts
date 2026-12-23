import assert from 'node:assert/strict';
import test from 'node:test';
import { buildFalGenerationRequest } from '../frontend/src/lib/fal-request-body';
import { getKlingV45ControlViolation, KLING_V45_FINAL_ENDPOINT } from '../frontend/src/lib/kling-v4-5-preview';
import { isKlingV45PromptWithinLimit } from '../frontend/src/lib/kling-v4-5-preview-controls';
import { KLING_V45_ENGINE as engine, KLING_V45_ENDPOINTS as endpoints } from '../frontend/src/config/fal-engines/kling-v4-5-preview';
import { buildGenerateRequestOptions } from '../frontend/app/api/generate/_lib/request-options';
import { buildGenerateValidationPayload } from '../frontend/app/api/generate/_lib/validation-payload';
import { parseFalQueueReceipt, readFalQueueReceipt } from '../frontend/src/lib/fal-queue-receipt';
import { parseDraftProof } from '../frontend/server/kling-v45/source';
import { prepareKlingFinal } from '../frontend/server/kling-v45/workflow';
import { customerEngineCatalogEntry } from '../frontend/src/lib/customer-engine-catalog';
import { usesReferenceMedia } from '../frontend/src/lib/reference-rights';
import { validateKlingV4OwnedMedia } from '../frontend/app/api/generate/_lib/kling-v4-owned-media';
import { resolveFalJobQueue } from '../frontend/server/fal-job-queue';

const engineId = 'kling-v4-5-preview';
const prompt = 'Follow a yellow bike alongside a train. Cut to the child inside.';
const start = 'https://media.maxvideoai.com/still-a.webp';
const end = 'https://media.maxvideoai.com/still-b.webp';
const draft = { engineId, prompt, durationSec: 10, resolution: '480p', mode: 't2v' };
const make = (extra = {}) => buildFalGenerationRequest({ ...draft, ...extra }, 'unrelated/model');

test('only two native inputs, 480p by default, integer 3 to 45 seconds, native sound', () => {
  assert.deepEqual(engine.modes, ['t2v', 'i2v']);
  assert.deepEqual(buildFalGenerationRequest({ engineId, prompt }, 'unrelated/model'),
    { model: endpoints.t2v, requestBody: { duration: 10, prompt, resolution: '480p', aspect_ratio: '16:9' } });
  assert.equal(JSON.stringify(customerEngineCatalogEntry(engine)).includes('kling/v4.5-preview'), false);
  for (const durationSec of [3, 10, 45]) for (const resolution of ['480p', '1080p']) {
    assert.deepEqual(make({ durationSec, resolution, aspectRatio: '21:9', audio: true }),
      { model: endpoints.t2v, requestBody: { prompt, duration: durationSec, aspect_ratio: '21:9', resolution } });
  }
  assert.equal(isKlingV45PromptWithinLimit('a'.repeat(26000) + '日'.repeat(11000)), true);
  assert.equal(isKlingV45PromptWithinLimit('a'.repeat(26001) + '日'.repeat(11000)), false);
  assert.equal(isKlingV45PromptWithinLimit('🤖'.repeat(22000)), true);
  for (const more of [{ durationSec: 2 }, { durationSec: 46 }, { durationSec: 5.5 }, { durationOption: 'auto' },
    { fps: 24 }, { resolution: '720p' }, { resolution: '4k' }, { prompt: '' }, { mode: 'ref2v' }, { audio: false },
    { loop: true }, { negativePrompt: 'jump' }, { elements: [] }, { seed: 1 }, { cfgScale: 1 }, { voiceControl: true },
    { imageUrl: start }, { endImageUrl: end }, { referenceImages: [start] }, { durationOption: 11 },
    { multiPrompt: [] }, { videoUrl: end }, { extraInputValues: { draft_id: 'forged' } }, { draft_id: 'forged' }]) {
    assert.throws(() => make(more), JSON.stringify(more));
  }
});

test('first and optional last frames are projected once without aspect ratio and without a reference mode', async () => {
  const inputs = [start, end].map((url, i) => ({ kind: 'image', url, name: 'still', size: 234, type: 'image/webp',
    slotId: i ? 'end_image_url' : 'image_url', assetId: 'ref' + i }));
  assert.deepEqual(make({ mode: 'i2v', inputs, imageUrl: start, endImageUrl: end }), {
    model: endpoints.i2v, requestBody: { prompt, duration: 10, resolution: '480p', start_image_url: start, end_image_url: end },
  });
  assert.equal(make({ mode: 'i2v', inputs: inputs.slice(0, 1) }).requestBody.start_image_url, start);
  for (const extra of [{ inputs: inputs.slice(1) }, { inputs, imageUrl: end }, { inputs, aspectRatio: '9:16' },
    { inputs: [inputs[0], inputs[0]] }, { inputs: [{ ...inputs[0], dataUrl: 'data:bad' }] }]) {
    assert.throws(() => make({ mode: 'i2v', ...extra }));
  }
  const rejected = await validateKlingV4OwnedMedia({ engineId, userId: 'owner', mode: 'i2v',
    attachments: [{ ...inputs[0], assetId: undefined, kind: 'image' }], referenceMediaItems: [] });
  assert.equal(rejected.ok, false);
});

test('Create validates both text and owned frames before billing with the same effective defaults', () => {
  for (const mode of ['t2v', 'i2v'] as const) {
    for (const settings of [{}, { durationSec: 45, resolution: '1080p' }]) {
      const first = mode === 'i2v' ? start : undefined;
      const last = mode === 'i2v' ? end : undefined;
      const result = buildGenerateRequestOptions({ engine, mode, body: { engineId, mode, prompt, ...settings }, isBytePlusV1a: false });
      assert.ok(result.ok, JSON.stringify(result));
      const options = result.options;
      assert.equal(options.audioEnabled, true);
      assert.equal(options.durationSec, settings.durationSec ?? 10);
      assert.equal(options.effectiveResolution, settings.resolution ?? '480p');
      assert.equal(options.supportsAspectRatio, mode === 't2v');
      const check = buildGenerateValidationPayload({ ...options, engineId, mode, prompt, isBytePlusV1a: false,
        inputSchema: engine.inputSchema, maxUploadedBytes: 0, validationDuration: options.durationSec,
        initialImageUrl: first, startImageUrl: first, endImageUrl: last, lastFrameUrl: last,
        resolvedFirstFrameUrl: undefined, normalizedReferenceImages: [], videoUrls: [], audioUrls: [],
        resolvedAudioUrl: undefined, sourceInputVideoUrl: undefined, referenceMediaItems: [],
        referenceValuesByField: {}, referenceProvenanceIssues: [], elements: null, multiPrompt: null });
      assert.ok(check.ok, JSON.stringify(check));
      assert.equal(check.payload.generate_audio, undefined);
    }
  }
});

test('durable receipts accept only matching preview URLs and verified output identities', async () => {
  const prefix = 'https://queue.fal.run/kling/v4.5-preview/requests/test';
  for (const endpoint of [...Object.values(endpoints), KLING_V45_FINAL_ENDPOINT]) {
    const envelope = { request_id: 'test', response_url: prefix, status_url: prefix + '/status', cancel_url: prefix + '/cancel' };
    const receipt = parseFalQueueReceipt(endpoint, 'test', envelope);
    assert.deepEqual(readFalQueueReceipt(receipt, 'test'), receipt);
    for (const responseUrl of [prefix.replace('v4.5-preview', 'v4'), prefix + '?other=true', prefix.replace('test','other'),
      prefix.replace('fal.run', 'fal.run.example.com')]) {
      assert.throws(() => readFalQueueReceipt({ ...receipt, responseUrl }, 'test'));
    }
    const queue = await resolveFalJobQueue({ jobId: 'job', requestId: 'test', engineId, legacyModel: endpoint }, {
      client: {} as never, queryFn: (async () => [{ receipt }]) as never,
      fetchFn: async (url, init) => {
        assert.equal(String(url), prefix);
        assert.equal(init?.method, 'GET');
        return Response.json({ video: { url: 'https://fal.media/video.mp4' } });
      },
    });
    assert.equal((await queue.result()).requestId, 'test');
  }
});

test('only server materialization can finalize, with the opaque token alone and a live millisecond deadline', async () => {
  const expiresAt = Date.now() + 3600000;
  const draftId = 'd'.repeat(253);
  const proof = parseDraftProof({ draft_id: draftId, draft_expires_at: expiresAt });
  assert.throws(() => parseDraftProof({ draft_id: draftId, draft_expires_at: expiresAt }, expiresAt), { code: 'DRAFT_EXPIRED' });
  assert.throws(() => parseDraftProof({ draft_id: draftId, draft_expires_at: expiresAt / 1000 }));
  const final = { ...proof, mode: 't2v', durationSec: 10, draftJobId: 'job_draft' };
  const confirmation = { engineId, klingDraft: { draftJobId: final.draftJobId, confirmedTotalCents: 369, confirmedCurrency: 'USD' } };
  assert.equal(usesReferenceMedia(confirmation), true);
  for (const item of [{ trustedKlingV45Final: final }, { klingDraft: confirmation.klingDraft }, { draft_id: draftId }]) {
    assert.ok(getKlingV45ControlViolation('t2v', item));
  }
  for (const field of [{ prompt }, { durationSec: 10 }, { mode: 'i2v' }, { payment: { mode: 'direct' } },
    { draftId }, { inputs: [] }, { trustedKlingV45Final: final }, { engineId: 'kling-v4' }]) {
    await assert.rejects(prepareKlingFinal('owner', { ...confirmation, ...field }), { code: 'INVALID_DRAFT_REQUEST' });
  }
  assert.deepEqual(make({ resolution: '1080p', trustedKlingV45Final: final }),
    { model: KLING_V45_FINAL_ENDPOINT, requestBody: { draft_id: draftId } });
  assert.throws(() => make({ trustedKlingV45Final: final }));
  assert.throws(() => make({ resolution: '1080p', trustedKlingV45Final: { ...final, expiresAt: Date.now() - 1 } }));
});
