import assert from 'node:assert/strict';
import test from 'node:test';
import { creatorOperationInputSchema } from '../frontend/src/lib/toolbox/creator-tools';

const source = { role: 'source', source: { type: 'asset', assetId: 'owned-video', kind: 'video' } };

test('focus correction takes one owned video or photo and defaults to normal strength', () => {
  const block = { version: 1, toolId: 'video-focus-fix', inputs: [source], settings: {} };
  assert.deepEqual(creatorOperationInputSchema.parse(block).settings, { strength: 'normal' });
  assert.equal(creatorOperationInputSchema.safeParse({ ...block, settings: { strength: 'strong' } }).success, true);
  assert.equal(creatorOperationInputSchema.safeParse({ ...block, settings: { strength: 'none' } }).success, false);
  const photo = { ...source, source: { ...source.source, kind: 'image' } };
  assert.equal(creatorOperationInputSchema.safeParse({ ...block, inputs: [photo] }).success, true);
  assert.equal(creatorOperationInputSchema.safeParse({ ...block, inputs: [photo], settings: { strength: 'strong' } }).success, false);
  assert.equal(creatorOperationInputSchema.safeParse({ ...block, inputs: [{ ...photo, segment: { startSec: 1, endSec: 2 } }] }).success, false);
});

test('photo focus uses the documented Lens Blur V2 parameters and 24 MP price buckets', async () => {
  const { prepareCreatorProfile } = await import('../frontend/src/server/tools/creator-profiles');
  const { buildPhotoFocusProviderInput, prepareCreatorPhotoFocusProvider, quoteCreatorPhotoFocus } = await import('../frontend/src/server/tools/creator-profiles-focus');
  const { validateCreatorFinalFacts } = await import('../frontend/src/server/tools/creator-finalize');
  const asset = { type: 'asset' as const, assetId: 'owned-photo', kind: 'image' as const };
  const input = creatorOperationInputSchema.parse({ version: 1, toolId: 'video-focus-fix', inputs: [{ role: 'source', source: asset }], settings: {} });
  const facts = { kind: 'image' as const, width: 6000, height: 4000, durationSec: null, hasAudio: false, fps: null, sizeBytes: 1234, mimeType: 'image/jpeg' };
  const resolved = { input: input.inputs[0], asset, url: 'https://storage.example/owned.jpg', fingerprint: 'source', facts };
  const prepared = prepareCreatorProfile(input, [resolved]);
  assert.equal(prepared.request.surface, 'image');
  assert.equal(prepareCreatorPhotoFocusProvider(prepared).endpoint, 'topaz/sharpen/image');
  assert.deepEqual(buildPhotoFocusProviderInput('https://storage.example/signed.jpg?signature=test'), {
    image_url: 'https://storage.example/signed.jpg?signature=test', model: 'Lens Blur V2', output_format: 'png',
  });
  assert.equal(quoteCreatorPhotoFocus(prepared).meta?.providerCostExactCents, 8);
  assert.equal(quoteCreatorPhotoFocus(prepareCreatorProfile(input, [{ ...resolved, facts: { ...facts, width: 6001 } }])).meta?.providerCostExactCents, 16);
  assert.doesNotThrow(() => validateCreatorFinalFacts(prepared, { ...facts, mimeType: 'image/png' }));
  assert.throws(() => validateCreatorFinalFacts(prepared, facts), /did not return a PNG/);
  assert.throws(() => validateCreatorFinalFacts(prepared, { ...facts, width: 3000 }), /image dimensions/);
  const portrait = prepareCreatorProfile(input, [{ ...resolved, facts: { ...facts, displayDimensions: { width: 4000, height: 6000 } } }]);
  assert.doesNotThrow(() => validateCreatorFinalFacts(portrait, { ...facts, width: 4000, height: 6000, mimeType: 'image/png' }));
});

test('the video focus service rejects overlong or too-short passages before resolving media', async (t) => {
  const previous = [process.env.CREATOR_FOCUS_FIX_ENABLED, process.env.TOPAZ_API_KEY, process.env.CREATOR_FOCUS_FIX_CREDIT_COST_CENTS];
  const keys = ['CREATOR_FOCUS_FIX_ENABLED', 'TOPAZ_API_KEY', 'CREATOR_FOCUS_FIX_CREDIT_COST_CENTS'];
  for (const [index, value] of ['1', 'fake-test-token', '10'].entries()) process.env[keys[index]] = value;
  t.after(() => keys.forEach((key, index) => { if (previous[index] === undefined) delete process.env[key]; else process.env[key] = previous[index]; }));
  const { prepareCreatorOperation } = await import('../frontend/src/server/tools/creator-sources');
  const resolve = async () => { assert.fail('invalid passages must fail before media resolution'); };
  for (const endSec of [1.5, 31.01]) {
    await assert.rejects(prepareCreatorOperation({ version: 1, toolId: 'video-focus-fix', inputs: [{ ...source, segment: { startSec: 1, endSec } }], settings: {} }, 'owner', { resolve }), /between 1 and 30 seconds/);
  }
});

test('a configured video focus pilot takes precedence over public availability', async (t) => {
  const environment = {
    CREATOR_FOCUS_FIX_ENABLED: '1',
    CREATOR_FOCUS_FIX_PILOT_USER_ID: 'focus-pilot-owner',
    TOPAZ_API_KEY: 'test-key-not-sent',
    CREATOR_FOCUS_FIX_CREDIT_COST_CENTS: '10',
  };
  const previous = Object.entries(environment).map(([key, value]) => {
    const saved = process.env[key];
    process.env[key] = value;
    return [key, saved] as const;
  });
  t.after(() => previous.forEach(([key, saved]) => {
    if (saved === undefined) delete process.env[key]; else process.env[key] = saved;
  }));
  const { isCreatorFocusFixEnabled } = await import('../frontend/src/server/tools/creator-focus-topaz');
  const { listCreatorToolProfiles } = await import('../frontend/src/server/tools/creator-profiles');
  const { prepareCreatorOperation } = await import('../frontend/src/server/tools/creator-sources');
  assert.equal(isCreatorFocusFixEnabled(), false);
  assert.equal(isCreatorFocusFixEnabled('other-account'), false);
  assert.equal(isCreatorFocusFixEnabled('focus-pilot-owner'), true);
  assert.equal(listCreatorToolProfiles().find(profile => profile.id === 'focus-topaz-proteus-v1')?.deploymentGateOpen, false);
  assert.equal(listCreatorToolProfiles({ userId: 'focus-pilot-owner' }).find(profile => profile.id === 'focus-topaz-proteus-v1')?.deploymentGateOpen, true);
  const input = { version: 1, toolId: 'video-focus-fix', inputs: [source], settings: {} };
  await assert.rejects(prepareCreatorOperation(input, 'other-account', { resolve: async () => assert.fail('an excluded account must not resolve or read source media') }), { code: 'ENGINE_UNAVAILABLE' });
  process.env.CREATOR_FOCUS_FIX_ENABLED = '0';
  assert.equal(isCreatorFocusFixEnabled('focus-pilot-owner'), true);
});

test('Topaz request uses the focus filter at the measured size and cadence', async () => {
  const { buildTopazFocusRequest } = await import('../frontend/src/server/tools/creator-focus-topaz');
  const url = 'https://storage.example/owned.mp4?signature=temporary';
  const facts = { width: 1920, height: 1080, fps: 23.976, durationSec: 10, mimeType: 'video/mp4' };
  const request = buildTopazFocusRequest(facts, 'strong', url);
  assert.deepEqual(request.filters, [{ model: 'prob-4', auto: 'Auto', focusFixLevel: 'Strong' }]);
  assert.deepEqual(request.output.resolution, { width: 1920, height: 1080 });
  assert.equal(request.output.frameRate, 23.976);
  assert.equal(request.output.audioTransfer, 'None');
  assert.deepEqual(request.source, { container: 'mp4', external: { provider: 's3', presignedUrl: url } });
});


test('Topaz submission is a single paid request and recovers a signed completed result by ID', async () => {
  const { buildTopazFocusRequest, readTopazFocusStatus, submitTopazFocusOnce } = await import('../frontend/src/server/tools/creator-focus-topaz');
  const requestId = '12345678-1234-4234-8234-123456789abc';
  const signedResult = 'https://topaz-results.example/output.mp4?signature=temporary';
  const input = buildTopazFocusRequest({ width: 1080, height: 1920, fps: 30, durationSec: 10, mimeType: 'video/quicktime' }, 'normal', 'https://storage.example/owned.mov');
  let submissions = 0;
  const accepted = await submitTopazFocusOnce(input, async (url, options) => {
    assert.equal(url, 'https://api.topazlabs.com/video/express');
    assert.equal(options?.method, 'POST');
    submissions++;
    return Response.json({ requestId });
  }, 'test-key-not-sent');
  assert.deepEqual(accepted, { kind: 'accepted', requestId });
  assert.equal(submissions, 1);
  const status = await readTopazFocusStatus(requestId, new AbortController().signal, async (url, options) => {
    assert.equal(url, `https://api.topazlabs.com/video/${requestId}/status`);
    assert.equal(options?.method, 'GET');
    return Response.json({ status: 'complete', download: { url: signedResult } });
  }, 'test-key-not-sent');
  assert.deepEqual(status, { kind: 'complete', data: { video: { url: signedResult } } });
});

test('focus operation keeps source sound and binds the intensity to the quote request', async () => {
  const { prepareCreatorProfile } = await import('../frontend/src/server/tools/creator-profiles');
  const input = creatorOperationInputSchema.parse({ version: 1, toolId: 'video-focus-fix', inputs: [source], settings: { strength: 'strong' } });
  const [entry] = input.inputs;
  const sources = [{ input: entry, asset: { type: 'asset' as const, assetId: 'owned-video', kind: 'video' as const },
    url: 'https://storage.example/owned.mp4', fingerprint: 'source-fingerprint',
    facts: { kind: 'video' as const, width: 1920, height: 1080, fps: 25, durationSec: 3.2, hasAudio: true, audioStartSec: 0, audioDurationSec: 3.2, sizeBytes: 1200, mimeType: 'video/mp4' } }];
  const prepared = prepareCreatorProfile(input, sources);
  assert.equal(prepared.profile.qualification, 'tool-specific');
  assert.equal(prepared.expectedDurationSec, 3.2);
  assert.equal(prepared.audioSourceRole, 'source');
  assert.equal(prepared.audioPolicy, 'preserve');
  assert.match(prepared.request.prompt, /strong strength/);
  assert.throws(() => prepareCreatorProfile(input, [{ ...sources[0], facts: { ...sources[0].facts, durationSec: 61 } }]), /1 and 60 seconds/);
});

test('Topaz estimate varies with actual frame count and budgets the output size', async () => {
  const { estimateTopazFocusCredits } = await import('../frontend/src/server/tools/creator-focus-topaz');
  const hd = { width: 1920, height: 1080, fps: 30, durationSec: 10, mimeType: 'video/mp4' };
  assert.equal(estimateTopazFocusCredits({ ...hd, durationSec: 1 }).credits, 1);
  assert.equal(estimateTopazFocusCredits(hd).credits, 2);
  assert.equal(estimateTopazFocusCredits({ ...hd, fps: 60 }).credits, 3);
  assert.equal(estimateTopazFocusCredits({ ...hd, frameCount: 600 }).credits, 3);
  const budget = estimateTopazFocusCredits({ ...hd, width: 3840, height: 2160, durationSec: 60 });
  assert(budget.bitrateKbps * 1000 * 60 / 8 <= 85 * 1024 ** 2);
});
