import { ApiError } from '@fal-ai/client';
import { FalQueueHttpError } from '@/lib/fal-queue-submit';
import { CONTENT_POLICY_VIOLATION, terminalGenerationFailureCode } from '@/lib/video-failure-codes';

// Correlate a terminal queue result with the job in server logs only.
const requestIds = new WeakMap<object, string>();
export function rememberResultId(error: object, requestId: string) {
  if (/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(requestId)) requestIds.set(error, requestId);
}

export function logVoiceRejection(jobId: string, rejection: NonNullable<ReturnType<typeof voiceRejection>>) {
  console.warn('[audio] voice request rejected', { jobId, requestId: requestIds.get(rejection), ...rejection });
}

const fields = new Set([
  'text', 'prompt', 'voice', 'stability', 'similarity_boost', 'language_code', 'output_format',
  'apply_text_normalization', 'timestamps', 'language_boost', 'voice_setting', 'audio_setting',
  'voice_setting.voice_id', 'voice_setting.speed', 'voice_setting.pitch', 'voice_setting.vol',
  'voice_setting.emotion', 'voice_setting.english_normalization', 'audio_setting.format',
  'audio_setting.sample_rate', 'audio_setting.channel', 'audio_setting.bitrate',
]);
const types = new Set(['missing', 'string_too_long', 'string_too_short', 'literal_error', 'enum',
  'value_error', 'greater_than_equal', 'less_than_equal', 'int_parsing', 'float_parsing']);

// These diagnostics also reach owned job snapshots. Never copy msg, input, ctx or unknown paths.
export function voiceRejection(error: unknown) {
  if (!(error instanceof ApiError) || ![400, 422].includes(error.status)) return undefined;
  const body = error.body;
  const details: Array<{ type?: unknown; loc?: unknown; categories?: unknown }> = Array.isArray(body?.detail) ? body.detail.slice(0, 8) : [];
  const issues: { field?: string; type?: string }[] = [];
  let code = terminalGenerationFailureCode(body?.code);
  for (const item of details) {
    code ??= terminalGenerationFailureCode(item?.type);
    const loc = item?.loc;
    const path = Array.isArray(loc) && loc.length <= 3 && loc.every(part => typeof part === 'string')
      ? loc.slice(loc[0] === 'body' ? 1 : 0).join('.') : '';
    const field = fields.has(path) ? path : undefined;
    const type = typeof item?.type === 'string' && types.has(item.type) ? item.type : undefined;
    if (field || type) issues.push({ field, type });
  }
  // A single refusal can list voice, language and text together. Those paths do
  // not identify a trigger. Only name a category if every entry agrees on it.
  const policy = code === CONTENT_POLICY_VIOLATION;
  const violence = policy && details.length > 0 && details.length === body.detail.length
    && details.every(item => item?.type === CONTENT_POLICY_VIOLATION
      && Array.isArray(item.categories) && item.categories.length === 1 && item.categories[0] === 'violence');
  const rejection = {
    status: error.status, stage: error instanceof FalQueueHttpError ? 'submit' : 'result',
    ...(policy ? { providerErrorCode: CONTENT_POLICY_VIOLATION } : {}),
    failureCode: policy ? (violence ? 'voice_violence_flagged' : 'voice_content_blocked') : code ?? 'voice_request_rejected',
    issues,
  };
  const id = requestIds.get(error);
  if (id) requestIds.set(rejection, id);
  return rejection;
}
