import assert from 'node:assert/strict';
import test from 'node:test';
import { creatorOperationInputSchema } from '../frontend/src/lib/toolbox/creator-tools';

const source = { role: 'source', source: { type: 'asset', assetId: 'owned-video', kind: 'video' } };

test('video focus correction takes one owned video and defaults to normal strength', () => {
  const block = { version: 1, toolId: 'video-focus-fix', inputs: [source], settings: {} };
  assert.deepEqual(creatorOperationInputSchema.parse(block).settings, { strength: 'normal' });
  assert.equal(creatorOperationInputSchema.safeParse({ ...block, settings: { strength: 'strong' } }).success, true);
  assert.equal(creatorOperationInputSchema.safeParse({ ...block, settings: { strength: 'none' } }).success, false);
  assert.equal(creatorOperationInputSchema.safeParse({ ...block, inputs: [{ ...source, source: { ...source.source, kind: 'image' } }] }).success, false);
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
