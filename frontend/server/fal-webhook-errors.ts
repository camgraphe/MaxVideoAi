import { generationIssues } from '@/lib/generation-issue-guidance';
import { CONTENT_POLICY_VIOLATION, terminalGenerationFailureCode } from '@/lib/video-failure-codes';
import { contentCheckInputCode, getInputFailureMessage, getKnownGenerationFailureMessage } from '@/lib/generation-failure-messages';
import type { FalWebhookPayload } from './fal-webhook-mapping-types';

const ERROR_MESSAGE_KEYS = [
  'error_message',
  'errorMessage',
  'message',
  'msg',
  'detail',
  'error',
  'reason',
  'status_message',
  'statusMessage',
  'status_reason',
  'statusReason',
  'status_detail',
  'statusDetail',
  'status_description',
  'statusDescription',
  'description',
  'failure',
  'failureReason',
  'cause',
];

function normalizeErrorText(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed.length) return null;
    if (/^(error|failed|null|undefined)$/i.test(trimmed)) return null;
    return trimmed;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (value instanceof Error) {
    return normalizeErrorText(value.message);
  }
  return null;
}

const contentRefusal = 'The request content was blocked by safety checks. Review the prompt and reference media before trying again.';

function falContentCode(value: unknown) {
  if (!value || typeof value !== 'object' || !('type' in value) || value.type !== 'content_policy_violation') return null;
  if ('msg' in value && (typeof value.msg !== 'string' ||
    !/^(?:The content could not be processed because it contained material flagged by a content checker|Flagged by (?:a )?content checker|Content blocked)\.?$/i.test(value.msg))) return CONTENT_POLICY_VIOLATION;
  if (!('loc' in value) || !Array.isArray(value.loc)) return CONTENT_POLICY_VIOLATION;
  const loc = value.loc[0] === 'body' ? value.loc.slice(1) : value.loc;
  const path = loc[0] === 'input' ? loc.slice(1) : loc;
  const [field, index] = path;
  if (typeof field !== 'string' || path.length > 2 || (path.length === 2 && (!Number.isSafeInteger(index) || index < 0 || !field.endsWith('_urls')))) return CONTENT_POLICY_VIOLATION;
  // loc contains the field that failed validation. Neither the rejected input nor the free-form message is public.
  return contentCheckInputCode(field) ?? CONTENT_POLICY_VIOLATION;
}

/** Only typed validation entries can attribute a refusal to a particular input. */
export function getFalContentCodeFromDetail(detail: unknown) {
  if (!Array.isArray(detail)) return falContentCode(detail);
  const entries = detail.slice(0, 50);
  const reasons = entries.map(falContentCode);
  if (!reasons.some(Boolean)) return null;
  const [first] = reasons;
  return first && entries.length === detail.length && reasons.every(reason => reason === first) ? first : CONTENT_POLICY_VIOLATION;
}

export function getFalContentRefusalFromDetail(detail: unknown): string | null {
  const code = getFalContentCodeFromDetail(detail);
  return code ? getInputFailureMessage({ failureCode: code }) ?? contentRefusal : null;
}

export type FalFailureCode = NonNullable<ReturnType<typeof getFalContentCodeFromDetail> | ReturnType<typeof terminalGenerationFailureCode>>;

/** Walk diagnostic envelopes only, never input, request metadata or arbitrary strings. */
export function extractFalFailureCode(...sources: unknown[]): FalFailureCode | null {
  const pending = [...sources];
  const seen = new Set<unknown>();
  const codes = new Set<FalFailureCode>();
  while (pending.length && seen.size < 40) {
    const current = pending.shift();
    if (!current || typeof current !== 'object' || seen.has(current)) continue;
    seen.add(current);
    const record = current as Record<string, unknown>;
    const detail = getFalContentCodeFromDetail(current);
    if (detail) codes.add(detail);
    if (Array.isArray(current)) continue;
    for (const value of [record.code, record.error_type, record.type]) {
      const code = terminalGenerationFailureCode(value);
      if (code && !detail) codes.add(code);
    }
    for (const key of ['payload', 'payload_error', 'body', 'error', 'detail', 'result', 'response', 'data']) {
      if (record[key] != null) pending.push(record[key]);
    }
  }
  if (codes.size === 1) return [...codes][0];
  return codes.size ? CONTENT_POLICY_VIOLATION : null;
}

/** Called only after the caller has independently confirmed a terminal failure. */
export function falQueueFailure(status: Record<string, unknown>, requestId: string | null) {
  const reportedId = status.request_id ?? status.requestId;
  const matched = requestId && (reportedId === undefined || reportedId === requestId);
  const failureCode = matched ? extractFalFailureCode(status) : null;
  const diagnostic = matched ? status.error_message ?? status.error : null;
  const message = getKnownGenerationFailureMessage({
    failureCode, message: typeof diagnostic === 'string' ? diagnostic : null,
  }) ?? generationIssues.unspecified.en;
  return { failureCode, message };
}

export function falFailureDiagnostic(
  payload: FalWebhookPayload, failed: boolean, context: unknown, fromPoll?: FalFailureCode | null,
) {
  const failureCode = failed ? fromPoll ?? extractFalFailureCode(payload, context) : null;
  const message = getKnownGenerationFailureMessage({ failureCode }) ?? extractFalErrorMessage(payload, failed ? context : null);
  return { failureCode, message };
}

function findFirstErrorMessage(payload: unknown): string | null {
  const visited = new Set<unknown>();
  const stack: unknown[] = [payload];
  let transportFallback: string | null = null;

  while (stack.length) {
    const current = stack.pop();
    if (!current || typeof current !== 'object') {
      const text = normalizeErrorText(current);
      if (text) {
        if (isTransportError(text)) transportFallback ??= text;
        else return text;
      }
      continue;
    }
    if (visited.has(current)) continue;
    visited.add(current);
    const refusal = getFalContentRefusalFromDetail(current);
    if (refusal) return refusal;
    if (Array.isArray(current)) {
      stack.push(...current.slice(0, 50).reverse());
      continue;
    }
    const record = current as Record<string, unknown>;
    // Traverse diagnostic containers only. Never treat echoed input, media URLs,
    // request IDs, status values, metrics or seeds as a failure explanation.
    const keys = ['payload', 'body', ...ERROR_MESSAGE_KEYS, 'result', 'response', 'data'];
    for (const key of keys.reverse()) {
      if (record[key] != null) stack.push(record[key]);
    }
  }
  return transportFallback;
}

function isTransportError(message: string): boolean {
  return /^(?:(?:unexpected|invalid)\s+)?(?:http\s+)?status(?:\s+code)?\s*:?\s*\d{3}\b|^unprocessable entity$/i.test(message);
}

export function extractFalErrorMessage(payload: FalWebhookPayload, additionalContext?: unknown): string | null {
  let fallback: string | null = null;
  for (const source of [payload.payload, additionalContext, payload.error, payload.result, payload.response, payload.data, payload]) {
    const candidate = findFirstErrorMessage(source);
    if (!candidate) continue;
    if (!isTransportError(candidate)) return candidate;
    fallback ??= candidate;
  }
  return fallback;
}
