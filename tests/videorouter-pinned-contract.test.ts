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

test('quote and submit rejections retain only verified public reasons', async () => {
  for (const [status, code, expected, outcome] of [
    [422, 'policy_violation', 'moderation', 'invalid'],
    [400, 'prompt_too_long', 'prompt_too_long', 'invalid'],
    [422, 'unknown-private-value', 'REQUEST_REJECTED', 'invalid'],
    [429, 'rpm_limit', 'rpm_limit', 'refused'],
  ] as const) {
    for (const phase of ['quote', 'submit']) {
      const denied = Response.json({ error: { code, message: 'private text' } }, { status });
      const result = phase === 'quote' ? run(candidate, denied) : run(candidate, Response.json(estimate(check)), denied);
      await assert.rejects(result.result, err => err instanceof VideoRouterSubmitError && err.code === expected && err.outcome === outcome);
      assert.equal(result.bodies.length, phase === 'quote' ? 1 : 2);
    }
  }
});

test('a refusal before rendering can identify a checked input but cannot diagnose an output', async () => {
  for (const [code, message, expected] of [
    ['policy_violation', 'Green net check rejected text (input)', 'prompt_blocked'],
    ['provider_invalid_input', 'Green net check rejected video (output)', 'REQUEST_REJECTED'],
  ]) {
    const denied = Response.json({ error: { code, message } }, { status: 422 });
    await assert.rejects(run(candidate, Response.json(estimate(check)), denied).result,
      err => err instanceof VideoRouterSubmitError && err.code === expected && err.outcome === 'invalid');
  }
});

const downloadMessage = 'task failed, code: InvalidParameter , message: Failed to download media (media[1], url: https://private.example/reference.png?token=secret)';
const redactedDownloadMessage = 'task failed, code: InvalidParameter , message: Failed to download media (media[1], url: [redacted]...)';
function poll(overrides: Record<string, unknown>) {
  const client = createPinnedVideoRouterClient('fixture', async (_url, options) => {
    assert.equal(options?.method, 'GET');
    return Response.json({ id: 'fixture', status: 'failed', data: null, ...overrides });
  });
  return client.getTask('fixture');
}

test('a terminal moderation verdict identifies the rejected input and never authorizes download recovery', async () => {
  const detail = 'task failed, code: DataInspectionFailed , message: Green net check rejected text (input)';
  const wrapped = 'Content moderation: the provider rejected the request. Provider detail: ' + detail;
  for (const fields of [
    { error: detail, data: undefined },
    { error: wrapped },
    { error: { code: 'task_failed', message: detail }, error_message: wrapped },
    { error_type: 'content_moderation', error_message: detail },
  ]) {
    const task = await poll(fields);
    assert.equal(task.errorCode, 'prompt_blocked');
    assert.match(task.message ?? '', /prompt was blocked by safety checks/i);
    assert.doesNotMatch(JSON.stringify(task), /green net|DataInspectionFailed|Provider detail|refund|reference_download_failed/i);
  }
  const unspecified = await poll({ error: "Content moderation: the provider's safety filter rejected this request's prompt or media." });
  assert.equal(unspecified.errorCode, 'moderation');
  assert.match(unspecified.message ?? '', /request was blocked by safety checks/i);
  assert.doesNotMatch(unspecified.message ?? '', /prompt was blocked|image was blocked/i);
  const image = await poll({ error: detail.replace('text (input)', 'image (input)') });
  assert.equal(image.errorCode, 'reference_image_blocked');
  assert.match(image.message ?? '', /reference image was blocked/i);
  for (const fields of [
    { error: { code: 'DataInspectionFailed' } },
    { error: 'unrelated error mentioning DataInspectionFailed' },
    { error: detail + ' https://private.example/private-prompt' },
    { error: detail, message: detail.replace('text (input)', 'image (input)') },
    { error: detail, status: 'cancelled' },
  ]) {
    const unknown = await poll(fields);
    assert.equal(unknown.errorCode ?? null, null);
    assert.doesNotMatch(JSON.stringify(unknown), /moderation|green net|DataInspectionFailed|private-prompt|refund|safety/i);
  }
});

test('a confirmed reference download error produces only a safe code on the matching terminal response', async () => {
  const type = 'provider_invalid_input';
  for (const fields of [
    { error_type: type, error_message: downloadMessage },
    { error: { type, message: downloadMessage, code: 'InvalidParameter' } },
    { error: { error_type: type, error_message: downloadMessage }, data: [] },
    { error: { code: type, message: downloadMessage } },
    { error_type: type, error_message: redactedDownloadMessage },
    { error: redactedDownloadMessage }, { error: { message: downloadMessage } },
  ]) {
    const task = await poll(fields);
    assert.equal(task.errorCode, 'reference_download_failed');
    assert.match(task.message ?? '', /could not download the reference image/);
    assert.equal(task.status, 'failed');
    assert.doesNotMatch(JSON.stringify(task), /private\.example|token=|secret|media\[1\]|InvalidParameter/);
  }
});

test('policy, cancellation, ambiguous errors and nonterminal responses cannot authorize a new render', async () => {
  const failure = { type: 'provider_invalid_input', message: downloadMessage };
  for (const fields of [
    { error: 'Failed to download media (media[1], url: [redacted]...)' },
    { error: { message: 'Failed to download media (media[1], url: https://private.example/reference.png)' } },
    { error: redactedDownloadMessage, cause: 'moderation' },
    { error: redactedDownloadMessage, error_code: 'content_filter' },
    { error: { message: redactedDownloadMessage, type: 'provider_timeout' } },
    { error: redactedDownloadMessage + ' Reason: content moderation.' },
    { error: redactedDownloadMessage.replace('[redacted]...', 'a policy refusal') },
    { message: redactedDownloadMessage },
    { error: redactedDownloadMessage, error_message: redactedDownloadMessage.replace('media[1]', 'media[2]') },
    { error: { ...failure, type: 'moderation' } }, { error: { ...failure, code: 'content_policy_violation' } },
    { error: { ...failure, details: { reason: 'content_policy_violation' } } },
    { error: failure, message: 'Rejected by moderation.' }, { error: failure, errors: [{ code: 'content_filter' }] },
    { error: { ...failure, message: 'Invalid input or unsupported media.' } },
    { error: { ...failure, message: downloadMessage + ' Content policy violation.' } },
    { error: failure, error_type: 'provider_timeout' }, { error: failure, status: 'canceled' },
    { error: failure, status: 'in_progress' }, { error: failure, data: undefined },
  ]) {
    const task = await poll(fields);
    assert.equal(task.errorCode ?? null, null);
    assert.doesNotMatch(JSON.stringify(task), /private\.example|token=|secret|InvalidParameter/);
  }
});

test('a contradictory failure with any output remains with the provider for reconciliation', async () => {
  const error = { type: 'provider_invalid_input', message: downloadMessage };
  for (const fields of [
    { data: [{ url: 'https://private.example/video.mp4' }] }, { data: [null, { url: 'https://private.example/video.mp4' }] },
    { data: [{}] }, { data: { url: 'https://private.example/video.mp4' } }, { output: 'https://private.example/video.mp4' },
  ]) {
    await assert.rejects(poll({ error, ...fields }), /^Error: VideoRouter returned conflicting output and failure$/);
  }
});

test('a documented output refusal is distinct from unsafe inputs and never enables reference recovery', async () => {
  for (const kind of ['image', 'video']) {
    const detail = 'task failed, code: DataInspectionFailed , message: Green net check rejected ' + kind + ' (output)';
    const task = await poll({ error: 'Content moderation: the provider rejected the request. Provider detail: ' + detail, message: detail });
    assert.equal(task.errorCode, 'output_' + kind + '_blocked');
    assert.match(task.message ?? '', new RegExp('generated ' + kind + ' was blocked', 'i'));
    assert.doesNotMatch(JSON.stringify(task), /reference_download_failed|Green net|DataInspectionFailed|refund/i);
    const conflicting = await poll({ error: detail, message: 'Green net check rejected image (input)' });
    assert.equal(conflicting.errorCode ?? null, null);
  }
});

test('pinned routes retain explicit cross-model input diagnostics without disclosing the provider payload', async () => {
  const checker = 'The content could not be processed because it contained material flagged by a content checker.';
  for (const [detail, code, expected] of [
    ['First and last frames must be different images', 'identical_keyframes', /different images/i],
    ['Invalid reference index 4 for image. Only 2 images provided.', 'missing_image_reference', /attach the missing image/i],
    ['Middle frame time must round strictly between the first and last requested frames at 24 fps.', 'invalid_middle_frame_time', /middle frame/i],
    ['input.reference_video_urls.0: ' + checker, 'reference_video_blocked', /reference video/i],
    ['audio_url: ' + checker, 'reference_audio_blocked', /reference audio/i],
  ] as const) {
    const task = await poll({ error: { message: detail } });
    assert.equal(task.errorCode, code);
    assert.match(task.message ?? '', expected);
    assert.doesNotMatch(JSON.stringify(task), /reference_download_failed|24 fps|image\. Only 2|flagged by a content checker/i);
    for (const fields of [{ message: 'Unknown upstream error' }, { error_type: 'provider_timeout' }]) {
      const conflict = await poll({ error: { message: detail }, ...fields });
      assert.equal(conflict.errorCode ?? null, null);
    }
  }
});
