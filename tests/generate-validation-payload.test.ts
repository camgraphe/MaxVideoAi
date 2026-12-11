import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { buildGenerateValidationPayload } from '../frontend/app/api/generate/_lib/validation-payload';
import { deriveGenerationAttachmentReferences, type ReferenceProvenanceIssue } from '../frontend/app/api/generate/_lib/attachment-references';
import type { ReferenceBudgetMediaItem } from '../frontend/lib/reference-budget';
import { MAGI_2_ENGINE_REGISTRY } from '../frontend/src/config/fal-engines/magi-2';
import { MINIMAX_H3_MAX_ENGINE } from '../frontend/src/config/fal-engines/minimax-h3-max';
import type { EngineInputSchema } from '../frontend/types/engines';

const root = process.cwd();
const routePath = join(root, 'frontend/app/api/generate/route.ts');
const helperPath = join(root, 'frontend/app/api/generate/_lib/validation-payload.ts');

const routeSource = readFileSync(routePath, 'utf8');
const serviceSource = readFileSync(join(root, 'frontend/src/server/video-generation/execute-video-generation.ts'), 'utf8');
const helperSource = existsSync(helperPath) ? readFileSync(helperPath, 'utf8') : '';

const baseParams = {
  engineId: 'seedance-2-0',
  mode: 't2v' as const,
  prompt: 'A cinematic mountain shot',
  multiPrompt: null,
  supportsResolution: true,
  effectiveResolution: '1080p',
  supportsAspectRatio: true,
  aspectRatio: '16:9',
  audioEnabled: true,
  isBytePlusV1a: false,
  supportsDuration: true,
  numFrames: null,
  validationDuration: 8,
  maxUploadedBytes: 0,
  resolvedFirstFrameUrl: null,
  lastFrameUrl: null,
  normalizedReferenceImages: [],
  videoUrls: [],
  audioUrls: [],
  resolvedAudioUrl: null,
  sourceInputVideoUrl: null,
  elements: null,
  endImageUrl: null,
  isLumaRay2: false,
  initialImageUrl: null,
  startImageUrl: null,
  inputSchema: null,
  referenceValuesByField: {},
  referenceMediaItems: [],
  referenceProvenanceIssues: [],
};

const h3KeyframeSlots = {
  image_url: ['https://example.test/start.png'],
  middle_image_url: ['https://example.test/middle.png'],
  end_image_url: ['https://example.test/end.png'],
};

const h3ReferenceSlots = {
  ...h3KeyframeSlots,
  reference_image_urls: ['https://example.test/character-1.png', 'https://example.test/character-2.png'],
};

const h3ReferenceParams: Parameters<typeof buildGenerateValidationPayload>[0] = {
  ...baseParams,
  engineId: MINIMAX_H3_MAX_ENGINE.id,
  mode: 'ref2v',
  effectiveResolution: '768P',
  audioEnabled: undefined,
  validationDuration: 10,
  lastFrameUrl: h3ReferenceSlots.end_image_url[0],
  normalizedReferenceImages: h3ReferenceSlots.reference_image_urls,
  inputSchema: MINIMAX_H3_MAX_ENGINE.inputSchema,
  referenceValuesByField: h3ReferenceSlots,
  referenceMediaItems: Object.entries(h3ReferenceSlots).flatMap(([fieldId, urls]) =>
    urls.map((url) => ({ fieldId, kind: 'image', url }))
  ),
};

test('MiniMax H3 Max accepts a timed middle frame with both ends and two character references', () => {
  const result = buildGenerateValidationPayload({
    ...h3ReferenceParams,
    validatedExtraInputValues: { middle_frame_time: 5 },
  });

  if (!result.ok) assert.fail(String(result.body.message ?? result.body.error));
  assert.equal(result.payload.image_url, h3ReferenceSlots.image_url[0]);
  assert.equal(result.payload.middle_image_url, h3ReferenceSlots.middle_image_url[0]);
  assert.equal(result.payload.end_image_url, h3ReferenceSlots.end_image_url[0]);
  assert.equal(result.payload.middle_frame_time, 5);
  assert.deepEqual(result.payload.reference_image_urls, h3ReferenceSlots.reference_image_urls);
});


test('MiniMax H3 Max rejects a start image by itself in reference mode before billing', () => {
  const result = buildGenerateValidationPayload({
    ...h3ReferenceParams,
    lastFrameUrl: null,
    normalizedReferenceImages: [],
    referenceValuesByField: { image_url: h3KeyframeSlots.image_url },
    referenceMediaItems: h3ReferenceParams.referenceMediaItems.filter(({ fieldId }) => fieldId === 'image_url'),
  });

  if (result.ok) assert.fail('A start image alone must not reach Fal reference-to-video');
  assert.equal(result.status, 400);
  assert.equal(result.body.error, 'H3_MAX_REFERENCE_REQUIRED');
  assert.match(String(result.body.message), /Image → Video/);
});

test('MiniMax H3 Max keyframes satisfy the reference requirement by themselves', () => {
  const result = buildGenerateValidationPayload({
    ...h3ReferenceParams,
    normalizedReferenceImages: [],
    referenceValuesByField: h3KeyframeSlots,
    referenceMediaItems: h3ReferenceParams.referenceMediaItems.filter(({ fieldId }) => fieldId !== 'reference_image_urls'),
    validatedExtraInputValues: { middle_frame_time: 5 },
  });

  if (!result.ok) assert.fail(String(result.body.message ?? result.body.error));
  assert.equal(result.payload.middle_image_url, h3KeyframeSlots.middle_image_url[0]);
});

test('MiniMax H3 Max rejects a middle frame with no time during request validation', () => {
  const result = buildGenerateValidationPayload(h3ReferenceParams);

  if (result.ok) assert.fail('Missing middle frame time passed request validation');
  assert.equal(result.status, 400);
  assert.equal(result.body.error, 'ENGINE_CONSTRAINT');
  assert.match(String(result.body.message), /middle frame time/i);
});

test('generate route delegates validation payload and required input checks', () => {
  assert.ok(existsSync(helperPath), 'validation payload building should live in the generate route _lib folder');
  assert.match(serviceSource, /generate\/_lib\/validation-payload/);
  assert.doesNotMatch(routeSource, /const validationPayload: Record<string, unknown> = \{\}/);
  assert.doesNotMatch(routeSource, /needsSourceVideoEdit/, 'required input branching belongs in validation-payload.ts');
  assert.doesNotMatch(routeSource, /validateRequest\(engine\.id, mode, validationPayload\)/);

  const lineCount = routeSource.split('\n').length;
  assert.ok(lineCount <= 1585, `/api/generate route should stay below 1585 lines after validation payload extraction, got ${lineCount}`);
});

test('generate route evaluates validation rejection before billing, job reservation, and provider submission', () => {
  const validationRejectionIndex = serviceSource.indexOf(
    'if (!validationPayloadResult.ok)'
  );
  const billingPreflightIndex = serviceSource.indexOf(
    'const billingPreflight = trustedIncludedTrialBilling'
  );
  const preparedExecutionIndex = serviceSource.indexOf(
    'return executePreparedVideoGeneration'
  );
  const preparedServiceSource = readFileSync(
    join(root, 'frontend/src/server/video-generation/execute-prepared-video-generation.ts'),
    'utf8'
  );
  const initialJobIndex = preparedServiceSource.indexOf(
    'const initialJobState = await createAtomicInitialVideoJob'
  );
  const bytePlusSubmissionIndex = preparedServiceSource.indexOf(
    'const submission = await adapters.submitBytePlusGenerateTask'
  );
  const providerSubmissionIndex = preparedServiceSource.indexOf(
    'return adapters.submitGenerateProviderTask'
  );

  assert.ok(validationRejectionIndex >= 0);
  assert.ok(validationRejectionIndex < billingPreflightIndex);
  assert.ok(billingPreflightIndex < preparedExecutionIndex);
  assert.ok(initialJobIndex >= 0);
  assert.ok(initialJobIndex < bytePlusSubmissionIndex);
  assert.ok(initialJobIndex < providerSubmissionIndex);
});

test('validation payload helper exposes the route contract', () => {
  assert.match(helperSource, /export type GenerateValidationPayloadResult/, 'GenerateValidationPayloadResult should be exported');
  assert.match(helperSource, /export function buildGenerateValidationPayload/, 'validation payload builder should be exported');
});

test('validation payload forwards runtime schema and original reference fields', () => {
  const inputSchema = {
    optional: [
      { id: 'image_urls', type: 'image', label: 'Images', modes: ['ref2v'] },
    ],
    referenceBudget: {
      fieldIds: ['image_urls'],
      modes: ['ref2v'],
      maxTotal: 1,
      countUniqueUrls: true,
    },
  } satisfies EngineInputSchema;
  const referenceValuesByField = { image_urls: ['original-field-value'] };
  const referenceMediaItems = [
    { fieldId: 'image_urls', kind: 'image', url: 'original-field-value' },
  ] satisfies ReferenceBudgetMediaItem[];
  const referenceProvenanceIssues = [
    {
      reason: 'missing-field-id',
      kind: 'audio',
      url: 'unassigned-audio',
    },
    {
      reason: 'missing-kind',
      fieldId: 'audio_urls',
      url: 'kindless-audio',
    },
  ] satisfies ReferenceProvenanceIssue[];
  let capturedContext: unknown;
  const result = buildGenerateValidationPayload({
    ...baseParams,
    inputSchema,
    referenceValuesByField,
    referenceMediaItems,
    referenceProvenanceIssues,
    deps: {
      validateRequestFn: (_engineId, _mode, _payload, context) => {
        capturedContext = context;
        return { ok: true };
      },
    },
  });

  assert.equal(result.ok, true);
  assert.deepEqual(capturedContext, {
    inputSchema,
    referenceValuesByField,
    referenceMediaItems,
    referenceProvenanceIssues,
  });
  assert.strictEqual(
    (capturedContext as { referenceValuesByField?: unknown })
      .referenceValuesByField,
    referenceValuesByField
  );
  assert.strictEqual(
    (capturedContext as { referenceMediaItems?: unknown }).referenceMediaItems,
    referenceMediaItems
  );
  assert.strictEqual(
    (capturedContext as { referenceProvenanceIssues?: unknown })
      .referenceProvenanceIssues,
    referenceProvenanceIssues
  );
});

test('validation payload helper builds base payload and mode flags', () => {
  const result = buildGenerateValidationPayload({
    ...baseParams,
    deps: {
      validateRequestFn: () => ({ ok: true }),
    },
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.payload, {
    prompt: 'A cinematic mountain shot',
    resolution: '1080p',
    aspect_ratio: '16:9',
    generate_audio: true,
    duration: 8,
  });
  assert.equal(result.needsImage, false);
  assert.equal(result.needsFirstLastFrames, false);
  assert.equal(result.needsSourceVideoEdit, false);
});

test('validation payload helper includes provider seed and safety checker controls', () => {
  const result = buildGenerateValidationPayload({
    ...baseParams,
    engineId: 'happy-horse-1-1',
    seed: 12345,
    safetyChecker: false,
    deps: {
      validateRequestFn: (_engineId, _mode, payload) => {
        assert.equal(payload.seed, 12345);
        assert.equal(payload.enable_safety_checker, false);
        return { ok: true };
      },
    },
  });

  assert.equal(result.ok, true);
  assert.equal(result.payload.seed, 12345);
  assert.equal(result.payload.enable_safety_checker, false);
});

test('validation payload helper includes loop for provider constraints', () => {
  const result = buildGenerateValidationPayload({
    ...baseParams,
    engineId: 'luma-ray-3-2',
    validationDuration: '10s',
    loop: true,
    deps: {
      validateRequestFn: (_engineId, _mode, payload) => {
        assert.equal(payload.loop, true);
        assert.equal(payload.duration, '10s');
        return { ok: true };
      },
    },
  });

  assert.equal(result.ok, true);
  assert.equal(result.payload.loop, true);
});

test('validation payload helper accepts BytePlus ref2v with video-only references', () => {
  const result = buildGenerateValidationPayload({
    ...baseParams,
    mode: 'ref2v',
    isBytePlusV1a: true,
    normalizedReferenceImages: [],
    videoUrls: ['https://cdn.maxvideoai.com/ref.mp4'],
    resolvedAudioUrl: 'https://cdn.maxvideoai.com/ref.wav',
    audioUrls: ['https://cdn.maxvideoai.com/ref.wav', 'https://cdn.maxvideoai.com/alt.wav'],
    deps: {
      validateRequestFn: () => ({ ok: true }),
    },
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.payload.video_urls, ['https://cdn.maxvideoai.com/ref.mp4']);
  assert.deepEqual(result.payload.audio_urls, [
    'https://cdn.maxvideoai.com/ref.wav',
    'https://cdn.maxvideoai.com/alt.wav',
  ]);
  assert.equal(result.needsReferenceImages, true);
});

test('validation payload helper rejects missing Luma image-to-video image', () => {
  const result = buildGenerateValidationPayload({
    ...baseParams,
    engineId: 'luma-ray-2',
    mode: 'i2v',
    isLumaRay2: true,
    deps: {
      validateRequestFn: () => ({ ok: true }),
    },
  });

  assert.equal(result.ok, false);
  assert.deepEqual(result.metric, {
    errorCode: 'IMAGE_URL_REQUIRED',
    meta: { engineId: 'luma-ray-2', mode: 'i2v' },
  });
  assert.equal(result.status, 400);
  assert.deepEqual(result.body, { ok: false, error: 'Image URL is required for Luma Ray 2 image-to-video' });
});

test('MAGI-2 validates the first and last frame attachments submitted by Create', () => {
  const { id: engineId, inputSchema } = MAGI_2_ENGINE_REGISTRY[0].engine;
  const startUrl = 'https://cdn.maxvideoai.com/start.webp';
  const endUrl = 'https://cdn.maxvideoai.com/end.webp';
  const mode = 'fl2v';
  const references = deriveGenerationAttachmentReferences({
    engineId,
    mode,
    inputSchema,
    attachments: [
      { kind: 'image', slotId: 'start_image_url', url: startUrl, name: 'start.webp', type: 'image/webp', size: 1024 },
      { kind: 'image', slotId: 'end_image_url', url: endUrl, name: 'end.webp', type: 'image/webp', size: 1024 },
    ],
  });
  const result = buildGenerateValidationPayload({
    ...baseParams,
    ...references,
    engineId,
    mode,
    inputSchema,
    validationDuration: 6,
  });

  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.payload.start_image_url, startUrl);
  assert.equal(result.payload.end_image_url, endUrl);
  assert.deepEqual(references.referenceValuesByField, {
    start_image_url: [startUrl],
    end_image_url: [endUrl],
  });
});

test('validation payload helper rejects missing first and last frames', () => {
  const result = buildGenerateValidationPayload({
    ...baseParams,
    mode: 'fl2v',
    resolvedFirstFrameUrl: 'https://cdn.maxvideoai.com/first.jpg',
    lastFrameUrl: null,
    deps: {
      validateRequestFn: () => ({ ok: true }),
    },
  });

  assert.equal(result.ok, false);
  assert.equal(result.metric?.errorCode, 'IMAGE_URL_REQUIRED');
  assert.deepEqual(result.body, { ok: false, error: 'Both first and last frames are required for this engine mode' });
});

test('validation payload helper converts engine constraint errors to route responses', () => {
  const result = buildGenerateValidationPayload({
    ...baseParams,
    deps: {
      validateRequestFn: () => ({
        ok: false,
        error: {
          code: 'ENGINE_CONSTRAINT',
          message: 'Unsupported duration',
          field: 'duration',
          allowed: [5, 10],
          value: 8,
        },
      }),
    },
  });

  assert.equal(result.ok, false);
  assert.deepEqual(result.metric, {
    errorCode: 'ENGINE_CONSTRAINT',
    meta: {
      field: 'duration',
      allowed: [5, 10],
      value: 8,
    },
  });
  assert.deepEqual(result.body, {
    ok: false,
    error: 'ENGINE_CONSTRAINT',
    message: 'Unsupported duration',
    field: 'duration',
    allowed: [5, 10],
    value: 8,
  });
});

test('validation payload helper includes image-to-video end frame for provider constraints', () => {
  let capturedPayload: Record<string, unknown> | null = null;
  const result = buildGenerateValidationPayload({
    ...baseParams,
    engineId: 'minimax-hailuo-02-text',
    mode: 'i2v',
    effectiveResolution: '512P',
    audioEnabled: false,
    initialImageUrl: 'https://cdn.maxvideoai.com/start.png',
    endImageUrl: 'https://cdn.maxvideoai.com/end.png',
    deps: {
      validateRequestFn: (_engineId, _mode, payload) => {
        capturedPayload = payload;
        return { ok: true };
      },
    },
  });

  assert.equal(result.ok, true);
  assert.equal(capturedPayload?.image_url, 'https://cdn.maxvideoai.com/start.png');
  assert.equal(capturedPayload?.end_image_url, 'https://cdn.maxvideoai.com/end.png');
});

test('validation payload helper rejects Kling 3.0 Omni reference end frame without start frame', () => {
  for (const engineId of ['kling-o3-standard', 'kling-o3-pro', 'kling-o3-4k']) {
    const result = buildGenerateValidationPayload({
      ...baseParams,
      engineId,
      mode: 'ref2v',
      normalizedReferenceImages: ['https://cdn.maxvideoai.com/reference.png'],
      endImageUrl: 'https://cdn.maxvideoai.com/end.png',
      deps: {
        validateRequestFn: () => ({ ok: true }),
      },
    });

    assert.equal(result.ok, false);
    assert.equal(result.status, 400);
    assert.deepEqual(result.metric, {
      errorCode: 'START_IMAGE_URL_REQUIRED',
      meta: { engineId, mode: 'ref2v' },
    });
    assert.deepEqual(result.body, {
      ok: false,
      error: 'End frame requires a start frame for Kling 3.0 Omni reference-to-video.',
    });
  }
});
