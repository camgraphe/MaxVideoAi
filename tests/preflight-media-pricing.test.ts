import assert from 'node:assert/strict';
import test from 'node:test';

import { listFalEngines } from '../frontend/src/config/falEngines.ts';
import { computeConfiguredPreflight } from '../frontend/src/server/engines.ts';
import { MINIMAX_H3_MAX_ENGINE } from '../frontend/src/config/fal-engines/minimax-h3-max.ts';
import { computeCanonicalBillingSnapshot } from '../frontend/server/pricing/quote-billing.ts';
import { resolveMediaAwarePreflight } from '../frontend/app/api/preflight/_lib/media-aware-preflight.ts';
import { ENV } from '../frontend/src/lib/env.ts';
import { parsePreflightRequestPayload } from '../frontend/app/api/preflight/_lib/preflight-request.ts';
import type { EngineCaps, PreflightRequest } from '../frontend/types/engines.ts';
import { withReviewedLasPreflightFixture } from './helpers/seedance-las-preflight-postgres-fixture';

function engineFor(id: string): EngineCaps {
  const engine = listFalEngines().find((entry) => entry.id === id)?.engine;
  assert.ok(engine, `Missing engine ${id}`);
  return engine;
}

function requestFor(engine: EngineCaps, mode: PreflightRequest['mode']): PreflightRequest {
  return {
    engine: engine.id,
    mode,
    durationSec: 6,
    resolution: '720p',
    aspectRatio: '16:9',
    ...(engine.fps?.includes(24) ? { fps: 24 } : {}),
    user: { memberTier: 'Member' },
  };
}

test('Seedance preflight rejects long reference videos with measured facts for the customer message', async () => {
  const engine = engineFor('seedance-2-5');
  const url = 'https://media.maxvideoai.com/user-assets/pricing-user/reference.mp4';
  const response = await resolveMediaAwarePreflight({
    userId: 'pricing-user',
    request: { ...requestFor(engine, 'extend'), inputs: [{ assetId: 'video-a', slotId: 'extension_source_videos', kind: 'video', url }] },
  }, {
    getConfiguredEngineFn: async () => engine,
    computeConfiguredPreflightFn: async () => { throw new Error('Invalid references must not get a quote'); },
    mediaConstraintDeps: { queryFn: async () => [{ asset_id: 'video-a', url, origin_url: null, original_name: 'reference.mp4', mime_type: 'video/mp4', size_bytes: 1000, duration_sec: 44, width: 1280, height: 720 }] as never[] },
  });
  assert.equal(response.ok, false);
  assert.equal(response.error?.code, 'MEDIA_COMBINED_DURATION_EXCEEDED');
  assert.equal(response.error?.field, 'extension_source_videos');
  assert.equal(response.error?.durationSec, 44);
});

test('media-aware preflight resolves the normalized Grok reference count and matches final billing', async () => {
  const engine = engineFor('grok-imagine-video-1-5');
  const request: PreflightRequest = {
    ...requestFor(engine, 'ref2v'),
    inputs: [
      {
        assetId: 'ref-a', slotId: 'reference_image_urls', kind: 'image',
        url: 'https://cdn.maxvideoai.com/private/a.png',
      },
      {
        assetId: 'ref-b', slotId: 'reference_image_urls', kind: 'image',
        url: 'https://cdn.maxvideoai.com/private/b.png',
      },
    ],
  };
  const preflight = await resolveMediaAwarePreflight(
    { request, userId: 'pricing-user' },
    { getConfiguredEngineFn: async () => engine },
  );
  assert.equal(preflight.ok, true);
  assert.equal(preflight.pricing?.meta?.referenceImageCount, 2);
  assert.deepEqual(preflight.pricing?.addons, [{ type: 'reference_images', amountCents: 2 }]);

  const finalBilling = await computeCanonicalBillingSnapshot({
    engine,
    durationSec: 6,
    resolution: '720p',
    aspectRatio: '16:9',
    mode: 'ref2v',
    membershipTier: 'member',
    referenceImageCount: 2,
  }, {
    pricingPolicy: {
      loadOverrides: async () => ({ status: 'loaded', rules: [], routingRules: [] }),
      warn: () => undefined,
    },
    membershipDiscounts: { member: 0, plus: 0.05, pro: 0.1 },
  });
  assert.equal(preflight.total, finalBilling.totalCents);
  assert.deepEqual(preflight.pricing?.base, finalBilling.base);
  assert.deepEqual(preflight.pricing?.addons, finalBilling.addons);
});

test('media-aware preflight prices LTX A2V from trusted metadata, never client duration', async () => {
  const engine = engineFor('ltx-2-5-fast');
  const audioUrl = 'https://cdn.maxvideoai.com/private/source.wav';
  const request: PreflightRequest = {
    ...requestFor(engine, 'a2v'),
    resolution: '1080p',
    inputs: [{
      assetId: 'audio-asset', slotId: 'audio_url', kind: 'audio',
      url: audioUrl,
    }],
  };
  const preflight = await resolveMediaAwarePreflight(
    { request, userId: 'pricing-user' },
    {
      getConfiguredEngineFn: async () => engine,
      mediaConstraintDeps: {
        queryFn: async () => [{
          asset_id: 'audio-asset', url: audioUrl, origin_url: null,
          original_name: 'source.wav', mime_type: 'audio/wav', size_bytes: 2_048,
          duration_sec: 9.25, width: null, height: null,
        }] as never[],
      },
    },
  );
  assert.equal(preflight.ok, true);
  assert.equal(preflight.pricing?.base.seconds, 9.25);
  assert.equal(preflight.pricing?.meta?.inputAudioDurationSec, 9.25);
  const finalBilling = await computeCanonicalBillingSnapshot({
    engine,
    durationSec: 6,
    resolution: '1080p',
    aspectRatio: '16:9',
    mode: 'a2v',
    membershipTier: 'member',
    inputAudioDurationSec: 9.25,
  }, {
    pricingPolicy: {
      loadOverrides: async () => ({ status: 'loaded', rules: [], routingRules: [] }),
      warn: () => undefined,
    },
    membershipDiscounts: { member: 0, plus: 0.05, pro: 0.1 },
  });
  assert.equal(preflight.total, finalBilling.totalCents);
  assert.deepEqual(preflight.pricing?.base, finalBilling.base);
  assert.deepEqual(preflight.pricing?.addons, finalBilling.addons);

  const clientDuration = await resolveMediaAwarePreflight(
    {
      request: {
        ...request,
        extraInputValues: { inputAudioDurationSec: 99 },
      },
      userId: 'pricing-user',
    },
    { getConfiguredEngineFn: async () => engine },
  );
  assert.equal(clientDuration.ok, false);
  assert.equal(clientDuration.error?.code, 'PRICING_MEDIA_FACTS_UNTRUSTED');
});

test('media-aware preflight fails closed when required trusted facts cannot be established', async () => {
  const grok = engineFor('grok-imagine-video-1-5');
  const noAuth = await resolveMediaAwarePreflight(
    { request: requestFor(grok, 'ref2v'), userId: null },
    { getConfiguredEngineFn: async () => grok },
  );
  assert.equal(noAuth.ok, false);
  assert.equal(noAuth.error?.code, 'PRICING_MEDIA_FACTS_UNVERIFIED');

  const ltx = engineFor('ltx-2-5-pro');
  const noAudio = await resolveMediaAwarePreflight(
    { request: { ...requestFor(ltx, 'a2v'), resolution: '1080p' }, userId: 'pricing-user' },
    { getConfiguredEngineFn: async () => ltx },
  );
  assert.equal(noAudio.ok, false);
  assert.equal(noAudio.error?.code, 'PRICING_MEDIA_FACTS_UNVERIFIED');
});

test('configured preflight rejects client media scalars even when an engine is already resolved', async () => {
  const engine = engineFor('ltx-2-5-fast');
  const result = await computeConfiguredPreflight({
    ...requestFor(engine, 'a2v'),
    resolution: '1080p',
    extraInputValues: { inputAudioDurationSec: 99 },
  }, {
    resolvedEngine: engine,
    trustedMediaPricingFacts: { inputAudioDurationSec: 9.25 },
  });
  assert.equal(result.ok, false);
  assert.equal(result.error?.code, 'PRICING_MEDIA_FACTS_UNTRUSTED');
});


test('H3 Max reference preflight explains a lone start frame before reading media or quoting', async () => {
  const engine = MINIMAX_H3_MAX_ENGINE;
  const result = await resolveMediaAwarePreflight({
    userId: 'pricing-user',
    request: {
      ...requestFor(engine, 'ref2v'),
      resolution: '768P',
      inputs: [{ assetId: 'start-frame', slotId: 'image_url', kind: 'image',
        url: 'https://media.maxvideoai.com/user-assets/pricing-user/start.png' }],
    },
  }, {
    getConfiguredEngineFn: async () => engine,
    processAttachmentsFn: async () => assert.fail('A start frame alone must not need a reference media read'),
    computeConfiguredPreflightFn: async () => assert.fail('A start frame alone must not get a reference quote'),
  });

  assert.equal(result.ok, false);
  assert.equal(result.error?.code, 'H3_MAX_REFERENCE_REQUIRED');
  assert.match(result.error?.message ?? '', /Image → Video/);
});

test('public preflight rejects client-declared H3 Max reference-token facts', async () => {
  const result = await computeConfiguredPreflight({
    engine: 'minimax-h3-max',
    mode: 'ref2v',
    durationSec: 5,
    resolution: '768P',
    fps: 24,
    extraInputValues: { verifiedReferenceTokenCount: 4_597 },
  }, {
    resolvedEngine: MINIMAX_H3_MAX_ENGINE,
    trustedMediaPricingFacts: { verifiedReferenceTokenCount: 4_096 },
  });

  assert.equal(result.ok, false);
  assert.equal(result.error?.code, 'PRICING_MEDIA_FACTS_UNTRUSTED');
});

test('ordinary public preflight stays anonymous and does not resolve an auth session', async () => {
  const engine = engineFor('flux-3');
  let authCalls = 0;
  const result = await resolveMediaAwarePreflight({
    request: requestFor(engine, 't2v'),
    resolveUserId: async () => {
      authCalls += 1;
      return null;
    },
  }, {
    getConfiguredEngineFn: async () => engine,
  });
  assert.equal(result.ok, true);
  assert.equal(authCalls, 0);
});

test('unknown-engine preflight keeps canonical errors without enabling schema bootstrap fallback', async () => {
  let computeOptions: unknown;
  const result = await resolveMediaAwarePreflight({
    request: requestFor(engineFor('flux-3'), 't2v'),
  }, {
    getConfiguredEngineFn: async () => undefined,
    computeConfiguredPreflightFn: async (_request, options) => {
      computeOptions = options;
      return {
        ok: false,
        messages: ['Unknown engine selection'],
        error: { code: 'ENGINE_NOT_FOUND', message: 'Unknown engine' },
      };
    },
  });

  assert.equal(result.error?.code, 'ENGINE_NOT_FOUND');
  assert.deepEqual(computeOptions, { bootstrap: false });
});

test('media-aware preflight rejects execution-only attachment fields before attachment processing', async () => {
  const engine = engineFor('grok-imagine-video-1-5');
  const forbiddenInputs = [
    { dataUrl: 'data:image/png;base64,c2VjcmV0' },
    { durationSec: 9.25 },
    { duration: 9.25 },
    { mediaDurationSec: 9.25 },
    { width: 1920 },
    { height: 1080 },
    { name: 'secret.png' },
    { type: 'image/png' },
    { size: 42 },
    { label: 'execution-only' },
    { unknownExecutionField: true },
  ];

  for (const forbidden of forbiddenInputs) {
    let processCalls = 0;
    const response = await resolveMediaAwarePreflight({
      request: {
        ...requestFor(engine, 'ref2v'),
        inputs: [{
          assetId: 'persisted-ref',
          slotId: 'reference_image_urls',
          kind: 'image',
          url: 'https://cdn.maxvideoai.com/private/reference.png',
          ...forbidden,
        }],
      } as unknown as PreflightRequest,
      userId: 'pricing-user',
    }, {
      getConfiguredEngineFn: async () => engine,
      processAttachmentsFn: async () => {
        processCalls += 1;
        return {
          ok: true,
          attachments: [],
          references: { normalizedReferenceImages: [] },
          trustedDurationSecByField: {},
        } as never;
      },
    });

    assert.equal(response.ok, false, `forbidden field ${Object.keys(forbidden)[0]} must fail`);
    assert.equal(response.error?.code, 'PREFLIGHT_REQUEST_INVALID');
    assert.equal(processCalls, 0, `forbidden field ${Object.keys(forbidden)[0]} reached processing`);
    assert.doesNotMatch(JSON.stringify(response), /c2VjcmV0|reference\.png|secret\.png/);
  }
});

test('media-aware preflight rejects malformed persisted references before attachment processing', async () => {
  const engine = engineFor('grok-imagine-video-1-5');
  const invalidInputs = [
    null,
    [],
    { assetId: '', slotId: 'reference_image_urls', kind: 'image', url: 'https://cdn.maxvideoai.com/a.png' },
    { assetId: 'asset', slotId: 'unknown_role', kind: 'image', url: 'https://cdn.maxvideoai.com/a.png' },
    { assetId: 'asset', slotId: 'reference_image_urls', kind: 'audio', url: 'https://cdn.maxvideoai.com/a.png' },
    { assetId: 'asset', slotId: 'reference_image_urls', kind: 'image', url: 'data:image/png;base64,c2VjcmV0' },
  ];

  for (const invalidInput of invalidInputs) {
    let processCalls = 0;
    const response = await resolveMediaAwarePreflight({
      request: {
        ...requestFor(engine, 'ref2v'),
        inputs: [invalidInput],
      } as unknown as PreflightRequest,
      userId: 'pricing-user',
    }, {
      getConfiguredEngineFn: async () => engine,
      processAttachmentsFn: async () => {
        processCalls += 1;
        return { ok: true } as never;
      },
    });

    assert.equal(response.ok, false);
    assert.equal(response.error?.code, 'PREFLIGHT_REQUEST_INVALID');
    assert.equal(processCalls, 0);
  }
});

for (const engineId of ['gemini-omni-flash', 'minimax-h3-max', 'minimax-h3']) {
  test(`${engineId} workspace resolutions reach canonical pricing while unknown resolution values remain rejected`, async () => {
    const engine = engineFor(engineId);
    for (const resolution of engine.resolutions) {
      const request: PreflightRequest = { ...requestFor(engine, 't2v'), resolution, audio: true };
      const response = await resolveMediaAwarePreflight(
        { request },
        { getConfiguredEngineFn: async () => engine },
      );
      assert.equal(response.ok, true, `${engineId} ${resolution} must yield a current quote`);
      assert.ok(response.total > 0, `${engineId} ${resolution} must retain a paid quote`);
      const billing = await computeCanonicalBillingSnapshot({
        engine, durationSec: 6, resolution, aspectRatio: '16:9', mode: 't2v',
        membershipTier: 'member', audio: true,
      }, {
        pricingPolicy: {
          loadOverrides: async () => ({ status: 'loaded', rules: [], routingRules: [] }),
          warn: () => undefined,
        },
        membershipDiscounts: { member: 0, plus: 0.05, pro: 0.1 },
      });
      assert.equal(response.total, billing.totalCents, `${engineId} ${resolution} quote must match canonical billing`);
    }
    const unsupported = await resolveMediaAwarePreflight(
      { request: { ...requestFor(engine, 't2v'), resolution: 'not-a-resolution' as PreflightRequest['resolution'] } },
      { getConfiguredEngineFn: async () => engine },
    );
    assert.equal(unsupported.ok, false, 'request parsing must keep its bounded resolution vocabulary');
  });

}

test('every catalog resolution is representable at the preflight request boundary', () => {
  for (const { engine } of listFalEngines()) {
    for (const resolution of engine.resolutions) {
      const parsed = parsePreflightRequestPayload({
        ...requestFor(engine, engine.modes[0]), resolution,
      });
      assert.equal(parsed.ok, true, `${engine.id}: ${resolution} must pass bounded request parsing`);
    }
  }
  const draft = { ...requestFor(engineFor('kling-v4-5-preview'), 't2v'), resolution: '480p' };
  assert.equal(parsePreflightRequestPayload({ ...draft, fps: 24 }).ok, false, 'Kling 4.5 has no selectable frame rate');
  for (const [engineId, mode] of [['kling-v4', 't2v'], ['kling-image-v4', 't2v']] as const) {
    assert.equal(parsePreflightRequestPayload({ ...requestFor(engineFor(engineId), mode), resolution: '8K' }).ok, false);
  }
});

test('archived Sora preflight rejects before reading configuration or quoting', async () => {
  for (const id of ['sora-2', 'sora-2-pro']) {
    const response = await resolveMediaAwarePreflight({ request: requestFor(engineFor(id), 't2v') }, {
      getConfiguredEngineFn: async () => { throw new Error('Unexpected configuration read'); },
      computeConfiguredPreflightFn: async () => { throw new Error('Unexpected pricing'); },
    });
    assert.equal(response.ok, false);
    assert.equal(response.error?.code, 'ENGINE_RETIRED');
  }
});

test('archived Seedance 1.5 preflight never quotes, even with direct execution enabled', { concurrency: false }, async () => {
  const original = {
    enabled: ENV.SEEDANCE_1_5_BYTEPLUS_ENABLED,
    provider: ENV.SEEDANCE_1_5_PROVIDER,
    modelId: ENV.BYTEPLUS_ARK_SEEDANCE_1_5_MODEL_ID,
    arkEnabled: ENV.BYTEPLUS_ARK_ENABLED,
  };
  try {
    ENV.SEEDANCE_1_5_BYTEPLUS_ENABLED = 'false';
    ENV.SEEDANCE_1_5_PROVIDER = 'fal';
    const response = await resolveMediaAwarePreflight({
      request: requestFor(engineFor('seedance-1-5-pro'), 't2v'),
    }, {
      getConfiguredEngineFn: async () => { throw new Error('Configuration must not be read'); },
      computeConfiguredPreflightFn: async () => { throw new Error('Pricing must not be reached'); },
    });
    assert.equal(response.ok, false);
    assert.equal(response.error?.code, 'ENGINE_RETIRED');
    const aliasResponse = await resolveMediaAwarePreflight({
      request: { ...requestFor(engineFor('seedance-1-5-pro'), 't2v'), engine: 'seedance-v1-5-pro' },
    }, {
      getConfiguredEngineFn: async () => { throw new Error('Alias must be blocked before configuration'); },
    });
    assert.equal(aliasResponse.error?.code, 'ENGINE_RETIRED');

    ENV.SEEDANCE_1_5_BYTEPLUS_ENABLED = 'true';
    ENV.SEEDANCE_1_5_PROVIDER = 'byteplus_modelark';
    ENV.BYTEPLUS_ARK_SEEDANCE_1_5_MODEL_ID = 'seedance-1-5-pro-251215';
    ENV.BYTEPLUS_ARK_ENABLED = 'true';
    const configured = await resolveMediaAwarePreflight({
      request: requestFor(engineFor('seedance-1-5-pro'), 't2v'),
    }, {
      getConfiguredEngineFn: async () => engineFor('seedance-1-5-pro'),
    });
    assert.equal(configured.ok, false);
    assert.equal(configured.error?.code, 'ENGINE_RETIRED');
  } finally {
    ENV.SEEDANCE_1_5_BYTEPLUS_ENABLED = original.enabled;
    ENV.SEEDANCE_1_5_PROVIDER = original.provider;
    ENV.BYTEPLUS_ARK_SEEDANCE_1_5_MODEL_ID = original.modelId;
    ENV.BYTEPLUS_ARK_ENABLED = original.arkEnabled;
  }
});


test('Seedance video preflight derives input seconds from owned records instead of the client duration flag', async () => {
  const engine = engineFor('seedance-2-5');
  const url = 'https://media.maxvideoai.com/user-assets/pricing-user/reference.mp4';
  let observed: unknown;
  const response = await resolveMediaAwarePreflight({ userId: 'pricing-user',
    request: { ...requestFor(engine, 'ref2v'), hasVideoInput: false,
      inputs: [{ assetId: 'video-duration', slotId: 'video_urls', kind: 'video', url }] } }, {
    getConfiguredEngineFn: async () => engine,
    computeConfiguredPreflightFn: async (request, options) => { observed = { hasVideoInput: request.hasVideoInput, duration: options?.trustedMediaPricingFacts?.inputVideoDurationSec }; return { ok: true } as never; },
    mediaConstraintDeps: { queryFn: async () => [{ asset_id: 'video-duration', url, origin_url: null, original_name: 'reference.mp4', mime_type: 'video/mp4', size_bytes: 1000, duration_sec: 4.25, width: 1280, height: 720 }] as never[] },
  });
  assert.equal(response.ok, true, JSON.stringify(response.error));
  assert.deepEqual(observed, { hasVideoInput: true, duration: 4.25 });
});

for (const { mode, slotId } of [
  { mode: 'extend', slotId: 'extension_source_videos' },
  { mode: 'v2v', slotId: 'video_url' },
  { mode: 'ref2v', slotId: 'video_urls' },
] as const) {
  test(`Seedance ${mode} prices an owned upload whose duration is measured during validation`, async () => {
    const engine = engineFor('seedance-2-5');
    const verify = async () => {
    const url = 'https://media.maxvideoai.com/user-assets/pricing-user/multipart.mp4';
    let pricedInputDuration: number | undefined;
    const response = await resolveMediaAwarePreflight({
      userId: 'pricing-user',
      request: {
        ...requestFor(engine, mode), durationSec: 4, resolution: '480p',
        inputs: [{ assetId: 'multipart-video', slotId, kind: 'video', url }],
      },
    }, {
      getConfiguredEngineFn: async () => engine,
      computeConfiguredPreflightFn: async (request, options) => {
        pricedInputDuration = options?.trustedMediaPricingFacts?.inputVideoDurationSec;
        return computeConfiguredPreflight(request, options);
      },
      mediaConstraintDeps: {
        queryFn: async () => [{
          asset_id: 'multipart-video', url, origin_url: null,
          original_name: 'video.mp4', mime_type: 'video/mp4', size_bytes: 33_353_296,
          duration_sec: null, width: null, height: null,
        }] as never[],
        detectVideoDimensionsFn: async () => ({ width: 1918, height: 1080 }),
        detectMediaDurationFn: async () => 15.041667,
      },
    });
    assert.equal(response.ok, true, JSON.stringify(response.error));
    assert.equal(pricedInputDuration, 15.041667);
    assert.ok(typeof response.total === 'number' && response.total > 0);
    if (mode === 'v2v') assert.equal(response.total,586);
    };
    if (mode === 'v2v') await withReviewedLasPreflightFixture({ engine, mode, durationSec: 4, resolution: '480p',
      aspectRatio: '16:9', hasVideoInput: true, inputVideoDurationSec: 15.041667 }, verify);
    else await verify();
  });
}
