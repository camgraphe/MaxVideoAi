import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { buildAudioCreationRequest, newAudioDraft } from '../frontend/src/lib/audio-creation';
import { validateAudioGenerateRequest } from '../frontend/src/server/audio/audio-generate-validation';
import { generateElevenVoiceTrack, generateMinimaxVoiceTrack } from '../frontend/src/server/audio/providers/standalone';
import { AudioProviderError } from '../frontend/src/server/audio/providers/error';
import { voiceRejection } from '../frontend/src/server/audio/providers/voice-rejection';
import { getKnownGenerationFailureMessage, localizeGenerationRefundDescription } from '../frontend/lib/generation-failure-messages';
import { mapGenerationStatusRecordToAgent } from '../frontend/src/server/generations/agent-generation-policy';
import { projectStudioConversationQuotes } from '../frontend/src/server/studio/conversation-quote-facts';

const { ValidationError } = createRequire(resolve('frontend/package.json'))('@fal-ai/client');
for (const voiceModel of ['eleven-v4', 'eleven-v4-turbo', 'minimax-2.8-hd'] as const) {
  test(voiceModel + ' serializes one quoted take and bounds result diagnostics', async () => {
    const script = 'a'.repeat(1131);
    const input = validateAudioGenerateRequest(buildAudioCreationRequest('voice', {
      ...newAudioDraft('voice'), voiceModel, script, speed: 1, language: 'english', minimaxVoiceId: 'Wise_Woman',
    }, 'en'));
    const mini = voiceModel === 'minimax-2.8-hd';
    const generate = mini ? generateMinimaxVoiceTrack : generateElevenVoiceTrack;
    let calls = 0;
    let sent!: { model: string; payload: Record<string, unknown> };
    await assert.rejects(generate(input, async (model, payload) => {
      calls++;
      sent = { model, payload };
      throw new ValidationError({ status: 422, message: 'PRIVATE', body: { detail: [
        { loc: mini ? ['body', 'voice_setting', 'voice_id'] : ['body', 'voice'], type: 'value_error', msg: 'PRIVATE', input: script },
        { loc: ['body', 'PRIVATE'], type: 'PRIVATE' },
      ] } });
    }), error => {
      assert.ok(error instanceof AudioProviderError);
      assert.equal(error.failures.length, 1);
      assert.deepEqual(error.failures[0].rejection, { stage: 'result', status: 422, failureCode: 'voice_request_rejected',
        issues: [{ field: mini ? 'voice_setting.voice_id' : 'voice', type: 'value_error' }] });
      assert.doesNotMatch(JSON.stringify(error), /PRIVATE|aaaaaa/);
      return true;
    });
    assert.equal(calls, 1);
    const { model, payload } = sent;
    assert.equal(model, mini ? 'fal-ai/minimax/speech-2.8-hd' : 'elevenlabs/tts/' + voiceModel);
    assert.deepEqual(JSON.parse(JSON.stringify(payload)), mini ? {
      prompt: script, voice_setting: { voice_id: 'Wise_Woman', speed: 1, vol: 1, pitch: 0, emotion: 'neutral', english_normalization: true },
      audio_setting: { format: 'mp3', sample_rate: 44100, channel: 1 }, language_boost: 'English', output_format: 'url',
    } : { text: script, voice: input.elevenVoiceId, stability: 0.5, similarity_boost: 0.75,
      language_code: 'en', output_format: 'mp3_44100_128', apply_text_normalization: 'auto', timestamps: true });
  });
}

test('HTTP status alone never proves moderation or transport outcome', () => {
  assert.equal(voiceRejection({ status: 422 }), undefined);
  const reject = (detail: unknown) => voiceRejection(new ValidationError({ status: 422, message: 'Unprocessable Entity', body: { detail } }));
  assert.equal(reject('moderation')?.failureCode, 'voice_request_rejected');
  assert.equal(reject([{ type: 'content_policy_violation' }])?.failureCode, 'content_policy_violation');
  assert.equal(reject([{ type: 'internal_error' }])?.failureCode, 'generation_service_error');
});

test('Web, receipts, Studio and MCP project the safe reason with separate refund evidence', () => {
  const failureCode = 'voice_request_rejected';
  const failureSettings = { providerFailure: { failureCode }, providers: { failures: [{ message: 'PRIVATE' }] } };
  for (const [locale, phrase] of [['fr', /voix off/], ['en', /voice request/], ['es', /voz en off/]] as const) {
    const message = getKnownGenerationFailureMessage({ locale, failureCode })!;
    assert.match(message, phrase);
    const receipt = localizeGenerationRefundDescription('Voice Over refund', 'en', failureCode);
    assert.ok(localizeGenerationRefundDescription(receipt, locale)?.includes(message));
  }
  const row = { job_id: 'aud_test', status: 'failed', surface: 'audio', message: 'PRIVATE', settings_snapshot: failureSettings };
  for (const payment_status of ['paid_wallet', 'refunded_wallet']) {
    const agent = mapGenerationStatusRecordToAgent({ ...row, payment_status } as Parameters<typeof mapGenerationStatusRecordToAgent>[0])!;
    assert.equal(agent.failureCode, failureCode);
    assert.match(agent.message!, /voice request was rejected/);
    assert.equal(agent.message!.includes('returned to your wallet'), payment_status === 'refunded_wallet');
    assert.doesNotMatch(JSON.stringify(agent), /PRIVATE/);
  }
  const [studio] = projectStudioConversationQuotes([{ status: 'failed', surface: 'audio', failureSettings,
    failureMessage: 'PRIVATE', quoteState: 'confirmed' } as Parameters<typeof projectStudioConversationQuotes>[0][number]]);
  assert.match(studio.failure!.message, /voice request was rejected/);
  assert.equal(studio.walletRefund, undefined);
});
