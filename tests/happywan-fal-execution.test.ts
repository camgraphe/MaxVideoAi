import assert from 'node:assert/strict';
import test from 'node:test';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import { buildFalGenerationRequest } from '../frontend/src/lib/fal-request-body';
import { extractVideoAsset, unwrapFalResponse } from '../frontend/src/lib/fal-response';
import type { GenerateAttachment, GeneratePayload } from '../frontend/src/lib/fal-types';
import { parsePreflightRequestPayload } from '../frontend/app/api/preflight/_lib/preflight-request';
import { resolveGenerateSourceVideoContext } from '../frontend/app/api/generate/_lib/source-video-context';
import { resolveMediaAwarePreflight } from '../frontend/app/api/preflight/_lib/media-aware-preflight';
import { validateNormalizedGenerationAttachments } from '../frontend/app/api/generate/_lib/normalized-generation-attachment-validation';
import { buildGenerateRequestOptions } from '../frontend/app/api/generate/_lib/request-options';

const source = 'https://media.maxvideoai.com/uploads/user-1/source.mp4';
const clip = 'https://media.maxvideoai.com/uploads/user-1/clip.mp4';
const image = 'https://media.maxvideoai.com/uploads/user-1/frame.png';
const audio = 'https://media.maxvideoai.com/uploads/user-1/speech.wav';

function attachment(slotId: string, kind: NonNullable<GenerateAttachment['kind']>, url: string): GenerateAttachment {
  return { slotId, kind, url, assetId: url, name: 'asset', type: `${kind}/example`, size: 1024 };
}

const payload = { engineId: 'happywan', prompt: 'A slow pan.', durationSec: 5 } satisfies GeneratePayload;

test('HappyWan uses the exact Fal parameter names, model defaults and endpoint for both versions', () => {
  for (const [engineId, namespace] of [['happywan', 'alibaba/happy-wan'], ['happywan-prime', 'alibaba/happy-wan/prime']]) {
    const entry = getFalEngineById(engineId);
    assert.ok(entry);
    assert.deepEqual(entry.modes.map(row => row.mode), ['t2v', 'i2v', 'ref2v', 'v2v', 'extend']);
    assert.equal(entry.engine.modeCaps?.v2v?.durationPolicy, 'source_video');
    assert.equal(entry.engine.modeCaps?.v2v?.duration, undefined);
    assert.equal(entry.engine.modeCaps?.extend?.extensionOutput, 'continuation');
    const result = buildFalGenerationRequest({ ...payload, engineId, mode: 't2v', jobId: 'job-1', fps: 24, seed: 1 }, 'unused');
    assert.deepEqual(result, { model: `${namespace}/text-to-video`, requestBody: {
      prompt: payload.prompt, duration: 5, resolution: '1080p', aspect_ratio: 'adaptive', audio: true,
    } });
  }
});

test('HappyWan image generation accepts an end frame alone', () => {
  const result = buildFalGenerationRequest({ ...payload, mode: 'i2v', audio: false, aspectRatio: '21:9',
    inputs: [attachment('end_image_url', 'image', image)] }, 'unused');
  assert.deepEqual(result, { model: 'alibaba/happy-wan/image-to-video', requestBody: {
    prompt: payload.prompt, duration: 5, resolution: '1080p', aspect_ratio: '21:9', audio: false, end_image_url: image,
  } });
});

test('HappyWan source workflows keep the selected source separate and preserve duplicate reference slots', () => {
  const refs = [attachment('reference_video_urls', 'video', clip), attachment('video_url', 'video', source),
    attachment('reference_image_urls', 'image', image), attachment('reference_video_urls', 'video', clip),
    attachment('reference_audio_urls', 'audio', audio)];
  const expected = { prompt: payload.prompt, resolution: '720p', audio: true, video_url: source,
    reference_video_urls: [clip, clip], reference_image_urls: [image], reference_audio_urls: [audio] };
  const edit = buildFalGenerationRequest({ ...payload, engineId: 'happywan-prime', mode: 'v2v', resolution: '720p', inputs: refs }, 'unused');
  assert.deepEqual(edit, { model: 'alibaba/happy-wan/prime/edit-video', requestBody: expected });
  const extend = buildFalGenerationRequest({ ...payload, mode: 'extend', resolution: '720p', inputs: refs }, 'unused');
  assert.deepEqual(extend, { model: 'alibaba/happy-wan/extend-video', requestBody: { ...expected, duration: 5 } });
  assert.throws(() => buildFalGenerationRequest({ ...payload, mode: 'extend', inputs: refs.slice(0, 1) }, 'unused'), /source video/i);
  assert.throws(() => buildFalGenerationRequest({ ...payload, mode: 'extend', inputs: refs, durationOption: 'auto' }, 'unused'), /duration/i);
  assert.throws(() => buildFalGenerationRequest({ ...payload, mode: 't2v', durationSec: 2.2 }, 'unused'), /duration/i);
});

test('HappyWan inline and wrapped Fal results retain provider output duration', () => {
  for (const response of [{ video: { url: clip, content_type: 'video/mp4' }, duration: 8.375 },
    { payload: { video: { url: clip, content_type: 'video/mp4' }, duration: 8.375 } }]) {
    const asset = extractVideoAsset(unwrapFalResponse(response));
    assert.equal(asset?.url, clip);
    assert.equal(asset?.durationSec, 8.375);
  }
});

test('HappyWan preflight admits duration omission for Modify and all 70 reference positions', () => {
  assert.equal(parsePreflightRequestPayload({ engine: 'happywan', mode: 'v2v', resolution: '1080p' }).ok, true);
  const inputs = [
    ...Array.from({ length: 50 }, (_, index) => ({ assetId: `image-${index}`, kind: 'image', slotId: 'reference_image_urls', url: image })),
    ...Array.from({ length: 10 }, (_, index) => ({ assetId: `video-${index}`, kind: 'video', slotId: 'reference_video_urls', url: clip })),
    ...Array.from({ length: 10 }, (_, index) => ({ assetId: `audio-${index}`, kind: 'audio', slotId: 'reference_audio_urls', url: audio })),
  ];
  const request = { engine: 'happywan-prime', mode: 'ref2v', durationSec: 45, resolution: '1080p', inputs };
  assert.equal(parsePreflightRequestPayload(request).ok, true);
  assert.equal(parsePreflightRequestPayload({ ...request, engine: 'kling-v4' }).ok, false);
});

test('HappyWan Modify inherits exact trusted source timing', () => {
  const context = { engineId: 'happywan-prime', engineLabel: 'HappyWan Prime', mode: 'v2v' as const,
    attachments: [], sourceInputVideoUrl: source, videoUrls: [clip, source], fallbackDurationSec: 5 };
  assert.deepEqual(resolveGenerateSourceVideoContext({ ...context, trustedSourceVideo: { url: source, durationSec: 8.625 } }),
    { ok: true, durationSec: 8.625, durationLabel: '8.625s', hasVideoInput: true });
  assert.equal(resolveGenerateSourceVideoContext({ ...context, trustedSourceVideo: { url: clip, durationSec: 8.625 } }).ok, false);
});

const persistedClip = (url: string, slotId: string) => ({
  assetId: url, url, kind: 'video' as const, slotId, name: 'clip.mp4', type: 'video/mp4', size: 1024,
});

test('HappyWan workspace quotes trust exact fractional source timing and count repeated input positions', async () => {
  const engine = getFalEngineById('happywan-prime')!.engine;
  const read = new Set<string>();
  const response = await resolveMediaAwarePreflight({ userId: 'owner', request: {
    engine: engine.id, mode: 'v2v', resolution: '720p', hasVideoInput: false,
    inputs: [persistedClip(clip, 'reference_video_urls'), persistedClip(source, 'video_url'), persistedClip(clip, 'reference_video_urls')]
      .map(({ assetId, url, kind, slotId }) => ({ assetId, url, kind, slotId })),
  } }, {
    getConfiguredEngineFn: async () => engine,
    mediaConstraintDeps: {
      queryFn: async <T>(_sql: string, params?: readonly unknown[]) => {
        assert.equal(params?.[0], 'owner');
        return [clip, source].map((url) => ({ asset_id: url, url, mime_type: 'video/mp4', size_bytes: 1024, duration_sec: '45' })) as T[];
      },
      inspectHappyWanVideoFn: async (url, userId) => {
        assert.equal(userId, 'owner');
        assert.equal(read.has(url), false);
        read.add(url);
        return { width: 1280, height: 720, fps: 24, durationSec: url === source ? 8.625 : 4.375 };
      },
    },
    computeConfiguredPreflightFn: async (request, options) => {
      assert.equal(request.durationSec, 8.625);
      assert.equal(request.hasVideoInput, true);
      assert.equal(request.audio, true);
      assert.deepEqual(options?.trustedMediaPricingFacts, { inheritedDurationSec: 8.625, inputVideoDurationSec: 17.375 });
      return { ok: true, total: 299 };
    },
  });
  assert.equal(response.ok, true, JSON.stringify(response));
  assert.equal(response.total, 299);
  assert.deepEqual([...read], [clip, source]);
});

test('HappyWan rejects repeated video positions exceeding 45 seconds before provider dispatch', async () => {
  const result = await validateNormalizedGenerationAttachments({ userId: 'owner', engineId: 'happywan', mode: 'extend',
    inputSchema: getFalEngineById('happywan')!.engine.inputSchema,
    attachments: [persistedClip(source, 'video_url'), persistedClip(clip, 'reference_video_urls'), persistedClip(clip, 'reference_video_urls')],
    mediaConstraintDeps: {
      queryFn: async <T>() => [clip, source].map(url => ({ asset_id: url, url, mime_type: 'video/mp4', size_bytes: 1024 })) as T[],
      inspectHappyWanVideoFn: async () => ({ durationSec: 16, fps: 24, width: 1280, height: 720 }),
    },
  });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.body.error, 'MEDIA_COMBINED_DURATION_EXCEEDED');
});

test('HappyWan rejects a different original even if it matches the legacy origin URL', async () => {
  const result = await validateNormalizedGenerationAttachments({ userId: 'owner', engineId: 'happywan', mode: 'v2v',
    inputSchema: getFalEngineById('happywan')!.engine.inputSchema, attachments: [persistedClip(source, 'video_url')],
    mediaConstraintDeps: {
      queryFn: async <T>() => [{ asset_id: source, url: clip, origin_url: source, mime_type: 'video/mp4', size_bytes: 1024 }] as T[],
      inspectHappyWanVideoFn: async () => assert.fail('an unmatched original must never be probed'),
    },
  });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.body.error, 'MEDIA_METADATA_UNVERIFIED');
});

test('HappyWan refuses non-integer or conflicting output duration before billing', () => {
  const engine = getFalEngineById('happywan')!.engine;
  const options = (body: Record<string, unknown>) => buildGenerateRequestOptions({ body: { prompt: 'A slow pan.', ...body }, engine, mode: 't2v', isBytePlusV1a: false });
  assert.equal(options({ durationSec: 4.5 }).ok, false);
  assert.equal(options({ durationSec: 5, durationOption: 6 }).ok, false);
  assert.equal(options({ durationSec: 5, durationOption: 'auto' }).ok, false);
  const defaults = options({});
  assert.equal(defaults.ok, true);
  if (defaults.ok) {
    assert.equal(defaults.options.durationSec, 5);
    assert.equal(defaults.options.effectiveResolution, '1080p');
    assert.equal(defaults.options.aspectRatio, 'auto');
    assert.equal(defaults.options.audioEnabled, true);
  }
});
