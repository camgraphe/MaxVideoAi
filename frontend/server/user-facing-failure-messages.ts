import { getSeedanceFailureMessage, seedanceFailureCodeFromMessage } from '@/lib/seedance-failure-messages';
import { getGeneratedImageFailureMessage, getKnownGenerationFailureMessage, getInputFailureMessage } from '@/lib/generation-failure-messages';
import { getWanImageFailureMessage } from '@/lib/wan-image-failure-messages';
import { SEEDANCE_CONTENT_BLOCKED, SEEDANCE_OUTPUT_AUDIO_BLOCKED, SEEDANCE_PROMPT_BLOCKED, SEEDANCE_REFERENCE_MEDIA_BLOCKED, SEEDANCE_REFERENCE_MEDIA_UNAVAILABLE, SEEDANCE_REFERENCE_VIDEO_BLOCKED, SEEDANCE_REFERENCE_VIDEO_DURATION_EXCEEDED } from '@/lib/video-failure-codes';

const DEFAULT_FAILURE_MESSAGE =
  'MaxVideoAI could not complete this render. Please retry in a few moments. If this keeps happening, contact support with your request ID.';
const DEFAULT_REFUND_REASON = 'Render could not be completed.';
const SEEDANCE_REFERENCE_FAILURE_MESSAGE =
  'Seedance blocked a reference image because it may contain a recognizable person or private content. Use a non-identifiable, stylized, or generated reference image and try again.';
const SEEDANCE_REFERENCE_REFUND_REASON = 'Reference image was blocked by Seedance safety checks.';
const SEEDANCE_START_FAILURE_MESSAGE =
  'Seedance could not start this render. Please retry in a few moments. If this keeps happening, contact support with your request ID.';
const SEEDANCE_START_REFUND_REASON = 'Seedance render could not start.';
const SEEDANCE_TASK_FAILURE_MESSAGE =
  'Seedance started this render but did not deliver a video. Retry with a simpler prompt or fewer reference assets.';
const SEEDANCE_TASK_REFUND_REASON = 'Seedance started the render but did not deliver a video.';
const SEEDANCE_COPYRIGHT_FAILURE_MESSAGE =
  'Seedance stopped this render after it started because its output checks detected possible copyright-restricted content. Change recognizable characters, brands, logos, franchise references, or source media before trying again.';
const SEEDANCE_COPYRIGHT_REFUND_REASON = 'Output was blocked for possible copyright-restricted content.';

type FailureCategory = 'busy' | 'copyright' | 'no_output' | 'reference' | 'safety' | 'start' | 'storage' | 'timeout' | 'unsupported';
type SeedanceSpecificFailure = 'copyright' | 'reference_safety' | 'start' | 'task_output';

const PROVIDER_OR_INTERNAL_PATTERN =
  /\b(?:fal(?:\.ai)?|fail\.ai|alibaba|dashscope|model\s+studio|byteplus|modelark|google\s+vertex|vertex\s+veo|google\s+veo\s+direct|kling\s+direct|provider|providers|provider_job_id|request_id|webhook|polling|api\s*key)\b/i;
const URL_OR_PAYLOAD_PATTERN = /https?:\/\/|\/v\d+\/|{.*}|^\[[\s\S]*\]$/i;
const OPAQUE_TRANSPORT_FAILURE_PATTERN =
  /\b(?:unexpected\s+)?(?:http\s+)?status(?:\s+code)?\s*:?\s*\d{3}\b|\bunprocessable entity\b/i;

function normalizeMessage(value: string | null | undefined): string | null {
  const normalized = value?.replace(/\s+/g, ' ').trim();
  return normalized?.length ? normalized : null;
}

function containsAny(value: string, needles: string[]): boolean {
  return needles.some((needle) => value.includes(needle));
}

function classifyFailure(message: string | null): FailureCategory | null {
  if (!message) return null;
  const lower = message.toLowerCase();

  if (containsAny(lower, ['copyright', 'copyright-restricted', 'copyright restriction'])) {
    return 'copyright';
  }

  if (
    containsAny(lower, [
      'responsible ai',
      'sensitive words',
      'content policy',
      'policy violation',
      'safety',
      'moderation',
      'prohibited content',
      'flagged',
      'refused this prompt',
      'blocked',
    ])
  ) {
    return 'safety';
  }

  // Fal's extracted input-download diagnostic no longer includes the input field or location.
  if (
    containsAny(lower, ['could not read the reference media', 'reference media could not be read']) ||
    (lower.includes('failed to download the file') && lower.includes('check if the url is accessible'))
  ) {
    return 'reference';
  }

  if (
    containsAny(lower, [
      'unsupported',
      'not supported',
      'invalid request',
      'invalid_request',
      'unprocessable',
      'cannot be processed for this engine',
      'selected inputs',
      'does not support',
    ])
  ) {
    return 'unsupported';
  }

  if (
    containsAny(lower, [
      'no result',
      'no video',
      'no video url',
      'no video output',
      'no usable output',
      'returned no',
      'without a usable output',
    ])
  ) {
    return 'no_output';
  }

  if (containsAny(lower, ['copy', 'copied', 'storage', 'download', 'fast-start', 'faststart'])) {
    return 'storage';
  }

  if (
    containsAny(lower, [
      'timeout',
      'timed out',
      'processing window',
      'expected window',
      'grace period',
      'non-terminal',
      'not ready',
      'exceeded',
    ])
  ) {
    return 'timeout';
  }

  if (
    containsAny(lower, [
      'rate limiting',
      'rate limit',
      'temporarily unavailable',
      'temporarily busy',
      'quota',
      'provider credits',
      'credits exhausted',
      'too many requests',
      'queue is',
    ])
  ) {
    return 'busy';
  }

  if (
    containsAny(lower, [
      'could not start',
      'start failed',
      'request failed',
      'sync failed',
      'missing provider_job_id',
      'provider job',
      'unable to determine',
      'status unavailable',
      'not found',
      'expired',
    ])
  ) {
    return 'start';
  }

  return null;
}

function classifySeedanceSpecificFailure(message: string | null): SeedanceSpecificFailure | null {
  if (!message) return null;
  const lower = message.toLowerCase();
  if (!lower.includes('seedance')) return null;
  if (containsAny(lower, ['copyright', 'copyright-restricted', 'copyright restriction'])) {
    return 'copyright';
  }
  if (lower.includes('started this render') && lower.includes('did not deliver a video')) {
    return 'task_output';
  }
  if (containsAny(lower, ['could not start', 'start failed', 'request failed', 'sync failed'])) {
    return 'start';
  }
  const hasRecognizablePersonSignal = containsAny(lower, [
    'recognizable person',
    'recognisable person',
    'identifiable people',
    'private content',
    'private information',
    'real person',
  ]);
  const hasBlockedImageSignal =
    containsAny(lower, ['reference image', 'input image']) &&
    containsAny(lower, ['blocked', 'safety', 'policy', 'sensitive']);
  if (hasRecognizablePersonSignal || hasBlockedImageSignal) {
    return 'reference_safety';
  }
  return null;
}

function messageForCategory(category: FailureCategory): string {
  switch (category) {
    case 'busy':
      return 'The render queue is temporarily busy. Please retry in a few moments.';
    case 'copyright':
      return SEEDANCE_COPYRIGHT_FAILURE_MESSAGE;
    case 'no_output':
      return 'The render finished without a usable output. Please retry or contact support with your request ID if it happens again.';
    case 'reference':
      return 'MaxVideoAI could not read the reference media for this render. Select the reference again or upload a new file before trying again.';
    case 'safety':
      return 'This request was blocked by safety checks. Review the prompt and any reference images, video, or audio before trying again.';
    case 'start':
      return 'MaxVideoAI could not start this render. Please retry in a few moments.';
    case 'storage':
      return 'The render finished, but MaxVideoAI could not prepare the output for download. Please retry.';
    case 'timeout':
      return 'This render exceeded the expected processing window. Please retry in a few moments.';
    case 'unsupported':
      return 'This request is not supported with the selected inputs. Adjust the prompt, media, or settings and try again.';
  }
}

function refundReasonForCategory(category: FailureCategory): string {
  switch (category) {
    case 'busy':
      return 'Render queue was temporarily busy.';
    case 'copyright':
      return SEEDANCE_COPYRIGHT_REFUND_REASON;
    case 'no_output':
      return 'Render finished without a usable output.';
    case 'reference':
      return 'Reference media could not be read.';
    case 'safety':
      return 'Request was blocked by safety checks.';
    case 'start':
      return 'Render could not start.';
    case 'storage':
      return 'Output could not be prepared for download.';
    case 'timeout':
      return 'Render exceeded the expected processing window.';
    case 'unsupported':
      return 'Request was not supported with the selected inputs.';
  }
}

function canReuseMessage(message: string): boolean {
  return (
    message.length <= 260 &&
    !PROVIDER_OR_INTERNAL_PATTERN.test(message) &&
    !OPAQUE_TRANSPORT_FAILURE_PATTERN.test(message) &&
    !URL_OR_PAYLOAD_PATTERN.test(message)
  );
}

export function isGenericFailureDescription(message: string | null | undefined): boolean {
  const normalized = normalizeMessage(message);
  if (!normalized) return true;
  return (
    OPAQUE_TRANSPORT_FAILURE_PATTERN.test(normalized) ||
    normalized.includes(DEFAULT_FAILURE_MESSAGE) ||
    normalized.includes(DEFAULT_REFUND_REASON)
  );
}

function sanitizeEngineLabel(value: string | null | undefined): string {
  const normalized = normalizeMessage(value) ?? 'Render';
  return normalized
    .replace(/\s+direct\b/gi, '')
    .replace(PROVIDER_OR_INTERNAL_PATTERN, 'Render')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeDurationSec(value: number | string | null | undefined): number | null {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null;
}

export function toUserFacingFailureMessage(message: string | null | undefined): string {
  const normalized = normalizeMessage(message);
  const knownMessage = getWanImageFailureMessage(normalized)
    ?? getSeedanceFailureMessage({ message: normalized }) ?? getGeneratedImageFailureMessage(normalized);
  if (knownMessage) return knownMessage;
  const seedanceFailure = classifySeedanceSpecificFailure(normalized);
  if (seedanceFailure === 'copyright') return SEEDANCE_COPYRIGHT_FAILURE_MESSAGE;
  if (seedanceFailure === 'reference_safety') return SEEDANCE_REFERENCE_FAILURE_MESSAGE;
  if (seedanceFailure === 'start') return SEEDANCE_START_FAILURE_MESSAGE;
  if (seedanceFailure === 'task_output') return SEEDANCE_TASK_FAILURE_MESSAGE;
  const category = classifyFailure(normalized);
  if (category === 'copyright') return messageForCategory(category);
  const sharedMessage = getKnownGenerationFailureMessage({ message: normalized });
  if (sharedMessage) return sharedMessage;
  if (category) return messageForCategory(category);
  if (normalized && canReuseMessage(normalized)) return normalized;
  return DEFAULT_FAILURE_MESSAGE;
}

export function toUserFacingRefundReason(message: string | null | undefined): string {
  const normalized = normalizeMessage(message);
  const wanImage = getWanImageFailureMessage(normalized);
  if (wanImage) return wanImage;
  if (getGeneratedImageFailureMessage(normalized)) return 'Generated image was blocked by safety checks.';
  const inputFailure = getInputFailureMessage({ message: normalized });
  if (inputFailure) return inputFailure;
  const specificCode = seedanceFailureCodeFromMessage(normalized);
  if (specificCode === SEEDANCE_PROMPT_BLOCKED) return 'Prompt was blocked by Seedance safety checks.';
  if (specificCode === SEEDANCE_CONTENT_BLOCKED) return 'Request was blocked by Seedance safety checks.';
  if (specificCode === SEEDANCE_REFERENCE_MEDIA_UNAVAILABLE) return 'Reference media could not be read.';
  if (specificCode === SEEDANCE_OUTPUT_AUDIO_BLOCKED) return 'Generated audio was blocked by safety checks.';
  if (specificCode === SEEDANCE_REFERENCE_MEDIA_BLOCKED) return 'Reference media was blocked by Seedance safety checks.';
  if (specificCode === SEEDANCE_REFERENCE_VIDEO_BLOCKED) return 'Reference video was blocked by Seedance safety checks.';
  if (specificCode === SEEDANCE_REFERENCE_VIDEO_DURATION_EXCEEDED) return 'The combined reference video duration exceeded the Seedance limit of 30 seconds.';
  const seedanceFailure = classifySeedanceSpecificFailure(normalized);
  if (seedanceFailure === 'copyright') return SEEDANCE_COPYRIGHT_REFUND_REASON;
  if (seedanceFailure === 'reference_safety') return SEEDANCE_REFERENCE_REFUND_REASON;
  if (seedanceFailure === 'start') return SEEDANCE_START_REFUND_REASON;
  if (seedanceFailure === 'task_output') return SEEDANCE_TASK_REFUND_REASON;
  const category = classifyFailure(normalized);
  if (category) return refundReasonForCategory(category);
  if (normalized && canReuseMessage(normalized)) return normalized;
  return DEFAULT_REFUND_REASON;
}

export function buildUserFacingRefundDescription(params: {
  engineLabel?: string | null;
  durationSec?: number | string | null;
  reason?: string | null;
}): string {
  const pieces = [`Refund ${sanitizeEngineLabel(params.engineLabel)}`];
  const durationSec = normalizeDurationSec(params.durationSec);
  if (durationSec) pieces.push(`${durationSec}s`);
  pieces.push(toUserFacingRefundReason(params.reason));
  return pieces.join(' - ');
}
