import assert from 'node:assert/strict';
import test from 'node:test';
import { createPinnedVideoRouterClient, type PinnedVideoRequest, VideoRouterSubmitError } from '../frontend/src/server/video-providers/videorouter/client';

const hostModel = 'wavespeed/minimax-h3-native';
const candidate: PinnedVideoRequest = {
  hostModel, maximumUsd: 0.41,
  body: { model: 'minimax/h3/wavespeed', provider: { only: ['wavespeed'], allow_fallbacks: false },
    duration_secs: 10, strict_duration: true, resolution: '480p', aspect_ratio: '9:16',
    prompt: 'Three objects on a desk.', prompt_extend: true },
};
const host = { id: hostModel, duration_secs: 10, resolution: '480p' };
const check = { accepted: true, hosts: [host], adjusted: {}, ignored_fields: [], assumed_inputs: [], unverified: [] };
function estimate(requestCheck: unknown) {
  return { object: 'pricing.estimate', type: 'video', currency: 'USD', model: hostModel,
    estimated_cost_usd: 0.405, max_cost_usd: 0.41, assumptions: { duration_secs: 10, aspect_ratio: '9:16', resolution: '480P' },
    request_check: requestCheck };
}
function run(candidate: PinnedVideoRequest, quote: Response, submit?: Response) {
  const bodies: Record<string, unknown>[] = [];
  const client = createPinnedVideoRouterClient('fixture', async (url, options) => {
    bodies.push(JSON.parse(String(options?.body)));
    if (new URL(String(url)).pathname === '/v1/pricing/estimate') return quote;
    assert.ok(submit, 'Unexpected paid POST');
    return submit;
  });
  return { bodies, result: client.createVideo(candidate) };
}
const classified = (expected: string) => (error: unknown) => error instanceof VideoRouterSubmitError && error.outcome === expected;

test('requires the exact host and settings, with no supplier adjustments or missing inputs', async () => {
  for (const invalid of [undefined, {}, { ...check, accepted: false }, { ...check, hosts: [] },
    { ...check, hosts: [host, host] }, { ...check, hosts: [{ ...host, id: 'other/minimax-h3' }] },
    { ...check, hosts: [{ ...host, duration_secs: 5 }] }, { ...check, hosts: [{ ...host, resolution: '768p' }] },
    { ...check, adjusted: { duration_secs: { requested: 10, used: 5 } } },
    { ...check, ignored_fields: [{ field: 'generate_audio' }] }, { ...check, assumed_inputs: ['start_image_url'] },
    { ...check, unverified: ['aspect_ratio'] }, { ...check, unverified: null }]) {
    const { bodies, result } = run(candidate, Response.json(estimate(invalid)));
    await assert.rejects(result, classified('refused'));
    assert.equal(bodies.length, 1);
  }
});

test('preserves the first and last frames on both calls when the source supplies the output ratio', async () => {
  const { aspect_ratio, ...body } = candidate.body;
  assert.ok(aspect_ratio);
  const request = { ...candidate, body: { ...body, start_image_url: 'https://fixture.test/a.png', end_image_url: 'https://fixture.test/b.png' } };
  const matched = estimate(check);
  const { bodies, result } = run(request, Response.json(matched), Response.json({ id: 'wavespeed:fixture' }));
  assert.equal((await result).providerJobId, 'wavespeed:fixture');
  assert.deepEqual(bodies, [{ ...request.body, type: 'video' }, request.body]);
  const missingFirst = run({ ...candidate, body: { ...body, end_image_url: request.body.end_image_url } }, Response.json(matched));
  await assert.rejects(missingFirst.result, classified('refused'));
  assert.equal(missingFirst.bodies.length, 0);
});

test('a definite unsupported option can fall back; policy refusals and lost acknowledgements keep their own dispositions', async () => {
  const declined = () => Response.json({ error: { code: 'prompt_extend_not_supported' } }, { status: 400 });
  await assert.rejects(run(candidate, declined()).result, classified('refused'));
  const noHost = () => Response.json({ error: { code: 'no_compatible_provider' } }, { status: 422 });
  const freeCheck = run(candidate, noHost());
  await assert.rejects(freeCheck.result, classified('refused'));
  assert.equal(freeCheck.bodies.length, 1);
  for (const [response, expected] of [
    [noHost(), 'refused'],
    [declined(), 'refused'], [Response.json({ error: { code: 'rpm_limit' } }, { status: 429 }), 'refused'],
    [Response.json({ error: { code: 'policy_violation' } }, { status: 422 }), 'invalid'],
    [Response.json({ task_id: 'possible-owner', error: { code: 'unsupported_duration' } }, { status: 400 }), 'uncertain'],
    [Response.json({ error: {} }, { status: 503 }), 'uncertain'],
  ] as const) {
    await assert.rejects(run(candidate, Response.json(estimate(check)), response).result, classified(expected));
  }
});
