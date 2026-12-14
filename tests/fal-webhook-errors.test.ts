import assert from 'node:assert/strict';
import test from 'node:test';

import { extractFalErrorMessage, extractFalFailureCode, falFailureDiagnostic } from '../frontend/server/fal-webhook-errors.ts';
import { toFalFailureMessage, toUserFacingFailureMessage, toUserFacingRefundReason } from '../frontend/server/user-facing-failure-messages.ts';

const contentError = {
  detail: [{ type: 'content_policy_violation', loc: ['body', 'image_url'],
    msg: 'The content could not be processed because it contained material flagged by a content checker.',
    input: 'https://private.test/reference?token=secret' }],
};

test('typed terminal diagnostics never infer a field from input, message prose or a mixed validation result', () => {
  const item = (field: string) => ({ type: 'content_policy_violation', loc: ['body', field], input: 'SECRET' });
  assert.equal(extractFalFailureCode({ payload: { detail: [item('image_url'), item('prompt')] } }), 'content_policy_violation');
  assert.equal(extractFalFailureCode({ body: { detail: [item('reference_audio_urls')] } }), 'reference_audio_blocked');
  assert.equal(extractFalFailureCode({ input: item('prompt'), error: 'SECRET' }), null);
  const failed = falFailureDiagnostic({ error: { code: 'internal_error', message: 'moderation SECRET' } }, true, null);
  assert.equal(failed.failureCode, 'generation_service_error');
  assert.match(failed.message!, /service error/);
  assert.doesNotMatch(failed.message!, /SECRET|safety/);
  assert.equal(falFailureDiagnostic({}, false, { body: contentError }).failureCode, null);
  const fromPoll = falFailureDiagnostic({ error: 'Unavailable' }, true, null, 'reference_video_blocked');
  assert.match(fromPoll.message!, /reference video was blocked/);
});

test('an unrecognized HappyWan error is never displayed as a verbatim prompt', () => {
  for (const engine of ['happywan', 'happywan-prime']) {
    assert.match(toFalFailureMessage('SECRET paid client scene', engine), /No specific reason/);
    assert.match(toFalFailureMessage('Safety service unavailable', engine), /service error/);
  }
});

test('official Fal webhook payload keeps content refusal instead of the transport 422 wrapper', () => {
  const message = extractFalErrorMessage({ status: 'ERROR', error: 'Unexpected status code: 422', payload: contentError });
  assert.match(toUserFacingFailureMessage(message), /safety checks/);
  assert.match(toUserFacingRefundReason(message), /safety checks/);
  assert.doesNotMatch(message ?? '', /private|token|secret|422/);
});

test('SDK result failure body wins over its generic Error message', () => {
  const sdkError = Object.assign(new Error('Unprocessable Entity'), { status: 422, body: contentError });
  assert.match(toUserFacingFailureMessage(extractFalErrorMessage({ error: sdkError })), /safety checks/);
});

test('provider type alone can identify content refusal without echoing rejected input', () => {
  const message = extractFalErrorMessage({ status: 'ERROR', payload: {
    detail: [{ type: 'content_policy_violation', loc: ['body', 'prompt'], input: 'private rejected prompt' }],
  } });
  assert.match(toUserFacingFailureMessage(message), /safety checks/);
  assert.doesNotMatch(message ?? '', /private rejected prompt/);
});

test('422 validation without content evidence must not be labeled moderation', () => {
  const message = extractFalErrorMessage({ status: 'ERROR', error: 'Unexpected status code: 422', payload: {
    detail: [{ type: 'value_error', loc: ['body', 'duration'], msg: 'Unsupported duration.', input: 20 }],
  } });
  assert.match(toUserFacingFailureMessage(message), /not supported/);
  assert.doesNotMatch(toUserFacingFailureMessage(message), /safety/);
});

test('successful payload identifiers, metrics and media are never error messages', () => {
  assert.equal(extractFalErrorMessage({ request_id: 'request-identifier', status: 'OK', payload: {
    video: { url: 'https://private.test/output.mp4' }, seed: 12, metrics: { inference_time: 3 },
  } }), null);
});

test('nested diagnostic message wins over sibling type and location fields', () => {
  assert.equal(extractFalErrorMessage({ error: { type: 'validation_error', detail: [
    { type: 'value_error', loc: ['body', 'prompt'], msg: 'Unsupported duration.' },
  ] } }), 'Unsupported duration.');
});

test('cyclic and arbitrary context does not become an error or loop forever', () => {
  const cyclic: Record<string, unknown> = { input: 'secret', request_id: 'opaque' };
  cyclic.detail = cyclic;
  assert.equal(extractFalErrorMessage({ error: cyclic }), null);
});

test('Fal webhook diagnostics prefer a nested provider message over an error type token', () => {
  const message = extractFalErrorMessage({
    status: 'ERROR',
    error: {
      detail: [
        {
          type: 'value_error',
          loc: ['body', 'prompt'],
          msg: 'The provider rejected the rendered input.',
        },
      ],
    },
  });

  assert.equal(message, 'The provider rejected the rendered input.');
});

test('structured moderation retains the verified input field without forwarding submitted values', () => {
  const detail = (loc: unknown[], msg = 'Flagged by a content checker.') => ({
    loc, msg, type: 'content_policy_violation', input: 'https://private.test/?token=secret',
  });
  for (const [loc, expected] of [
    [['body', 'prompt'], /prompt was blocked/i],
    [['body', 'input.start_image_url'], /reference image was blocked/i],
    [['body', 'input', 'reference_audio_urls', 0], /reference audio file was blocked/i],
    [['body', 'reference_video_urls', 1], /reference video was blocked/i],
  ] as const) {
    const message = extractFalErrorMessage({ error: { detail: [detail([...loc])] } });
    assert.match(toUserFacingFailureMessage(message), expected);
    assert.match(toUserFacingRefundReason(message), expected);
    assert.doesNotMatch(message ?? '', /private|token|secret|_url|https:/);
  }
  for (const entries of [
    [detail(['body', 'output_image_url'])], [detail(['body', 'prompt']), detail(['body', 'image_url'])],
    [detail(['body', 'prompt'], 'The generated result was rejected.')],
    [detail(['body', 'unknown', 'image_url'])],
  ]) {
    const message = extractFalErrorMessage({ error: { detail: entries } });
    assert.match(message ?? '', /request content was blocked/i);
    assert.doesNotMatch(message ?? '', /prompt was blocked|reference image was blocked|private|secret/i);
  }
});
