import { findGenerationIssue, generationIssues } from '@/lib/generation-issue-guidance';
import { contentCheckCodeFromMessage, getGenerationFailureFallbackMessage, getKnownGenerationFailureMessage } from '@/lib/generation-failure-messages';
import type { SubmitOutcome } from '@/lib/video-purchase-decision';
import type { NormalizedVideoProviderTask } from '../types';

type VideoBody = {
  model: string;
  provider: { only: string[]; allow_fallbacks: boolean };
  duration_secs: number;
  strict_duration: boolean;
  resolution: string;
  aspect_ratio?: string;
  prompt: string;
  input_references?: { type: string; image_url: { url: string } }[];
  start_image_url?: string;
  end_image_url?: string;
  generate_audio?: boolean;
  prompt_extend?: boolean;
};

export type PinnedVideoRequest = { body: VideoBody; hostModel: string; maximumUsd: number };

export class VideoRouterSubmitError extends Error {
  constructor(readonly outcome: Exclude<SubmitOutcome, 'accepted'>, readonly code: string) { super(code); }
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function amount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}
// Host-issued IDs can include a namespace before a UUID.
function taskId(id: unknown): id is string {
  return typeof id === 'string' && id.length <= 200 && /^[A-Za-z0-9_-]+(?::[A-Za-z0-9_-]+)*$/.test(id);
}
// These are refusals of a host capability, before a task is accepted. A moderation
// or bad-media error retains its original disposition.
const capabilityRefusals = new Set([
  'no_compatible_provider', 'unsupported_duration', 'resolution_not_supported', 'unsupported_resolution', 'unsupported_aspect_ratio', 'unsupported_reference_type',
  'unsupported_reference_count', 'unsupported_input_references', 'unsupported_parameter',
  'prompt_extend_not_supported', 'generate_audio_not_supported', 'seed_not_supported',
  'end_image_not_supported', 'start_image_not_supported', 'end_image_url_not_supported', 'start_image_url_not_supported',
  'input_references_not_supported', 'reference_images_not_supported', 'aspect_ratio_not_supported',
]);
function capabilityRefusal(status: number, code: unknown) {
  return (status === 400 || status === 422) && typeof code === 'string' && capabilityRefusals.has(code);
}

// A generic invalid-input or failed status can also represent moderation or a late render.
// Only this structured upstream signature identifies a reference fetch failure.
const errorFields = new Set(['type', 'code', 'message', 'param', 'error_type', 'error_code', 'error_message']);
const downloadFailure = /^(task failed,\s*code:\s*InvalidParameter\s*,\s*message:\s*)?Failed to download media\s*\(media\[\d+\],\s*url:\s*(?:https?:\/\/[^\s()]+|\[redacted\]\.\.\.)\)\.?$/i;
// The dashboard can wrap the upstream message in a help paragraph. Only the
// explicit moderation verdict is actionable. Never persist or display its raw text.
function terminalDiagnostic(value: unknown) {
  if (typeof value !== 'string') return null;
  const message = value.trim();
  const precise = contentCheckCodeFromMessage(message) ?? findGenerationIssue(message)?.code;
  if (precise) return precise;
  const detail = message.replace(/^Content moderation:[^\r\n]{1,400}?Provider detail:\s*/i, '');
  const match = /^(?:task failed,\s*code:\s*DataInspectionFailed\s*,\s*message:\s*)?Green net check rejected (text|image) \(input\)\.?$/i.exec(detail);
  if (match) return match[1].toLowerCase() === 'text' ? 'prompt_blocked' : 'reference_image_blocked';
  const output = /^(?:task failed,\s*code:\s*DataInspectionFailed\s*,\s*message:\s*)?Green net check rejected (image|video) \(output\)\.?$/i.exec(detail);
  if (output) return output[1].toLowerCase() === 'video' ? 'output_video_blocked' : 'output_image_blocked';
  return /^Content moderation: the provider's safety filter rejected this request's prompt or media\.(?:\s|$)/i.test(value.trim())
    ? 'moderation' : null;
}

function terminalErrorCode(data: Record<string, unknown>) {
  const error = data.error;
  if (data.cause != null || data.error_details != null ||
      (data.errors != null && !(Array.isArray(data.errors) && data.errors.length === 0))) return null;
  if (error != null && typeof error !== 'string' && (typeof error !== 'object' || Array.isArray(error))) return null;
  const nested = record(error);
  if (Object.entries(nested).some(([key, value]) => !errorFields.has(key) && value != null)) return null;
  const types = [data.error_type, nested.type, nested.error_type].filter(value => value != null);
  const codes = [data.error_code, data.code, nested.code, nested.error_code].filter(value => value != null);
  const messages = [data.error_message, data.message, nested.message, nested.error_message,
    typeof error === 'string' ? error : null].filter(value => value != null);
  const diagnostic = terminalDiagnostic(messages[0]);
  if (diagnostic) {
    const contradictsVerdict = [...types, ...codes].some(value => typeof value !== 'string' ||
      /(?:timeout|timed_out|rate_limit|concurrency_limit|insufficient_credits|spend_cap|invalid_api_key|unavailable)/i.test(value));
    return !contradictsVerdict && messages.every(value => terminalDiagnostic(value) === diagnostic) ? diagnostic : null;
  }
  // Download recovery can submit a second job. Require an explicit empty output field.
  if (!Object.hasOwn(data, 'data')) return null;
  const invalidInput = 'provider_invalid_input';
  if (!types.every(value => value === invalidInput) ||
      !codes.every(value => value === invalidInput || value === 'InvalidParameter')) return null;
  const first = messages[0];
  if (typeof first !== 'string' || !messages.every(value => typeof value === 'string' && value.trim() === first.trim())) return null;
  const signature = downloadFailure.exec(first.trim());
  if (!signature) return null;
  // GET may supply just the message in its error field. Require the embedded upstream
  // InvalidParameter code when the provider_invalid_input classification is absent.
  const officialMessage = typeof error === 'string' || typeof nested.message === 'string';
  const classifiedInput = types.includes(invalidInput) || codes.includes(invalidInput);
  return classifiedInput || (officialMessage && signature[1]) ? 'reference_download_failed' : null;
}

function confirmsExactRequest(value: unknown, request: PinnedVideoRequest) {
  const check = record(value);
  const { body, hostModel } = request;
  if (check.accepted !== true || !Array.isArray(check.hosts) || check.hosts.length !== 1) return false;
  const host = record(check.hosts[0]);
  if (host.id !== hostModel || host.duration_secs !== body.duration_secs ||
      String(host.resolution).toLowerCase() !== body.resolution) return false;
  // "not_checked" includes account balance and file fetchability even on valid estimates.
  return check.adjusted != null && typeof check.adjusted === 'object' && !Array.isArray(check.adjusted) &&
    Object.keys(check.adjusted).length === 0 &&
    [check.ignored_fields, check.unverified, check.assumed_inputs].every(list => Array.isArray(list) && list.length === 0);
}

const rateLimits = new Set(['concurrency_limit', 'rpm_limit', 'tpm_limit', 'org_rpm_limit']);

function refusedBeforeSubmission(status: number, code: unknown): code is string {
  if (typeof code !== 'string') return false;
  return capabilityRefusal(status, code) || (status === 402 && ['spend_cap_exceeded', 'insufficient_credits'].includes(code)) ||
    (status === 429 && rateLimits.has(code)) || (status === 401 && code === 'invalid_api_key') ||
    (status === 403 && code === 'missing_scope');
}

const inputSafetyCodes = new Set(['prompt_blocked', 'reference_image_blocked', 'reference_video_blocked', 'reference_audio_blocked']);
const inputValidationCodes = new Set(['identical_keyframes', 'invalid_middle_frame_time', 'missing_image_reference']);

function invalidSubmissionCode(body: Record<string, unknown>) {
  const code = record(body.error).code;
  if (code === 'prompt_too_long') return code;
  const policy = code === 'policy_violation' || code === 'content_policy_violation';
  if (!policy && code !== 'provider_invalid_input' && code !== 'invalid_request') return 'REQUEST_REJECTED';
  const detail = terminalErrorCode(body);
  if (detail && inputSafetyCodes.has(detail)) return detail;
  if (policy || detail === 'moderation') return 'moderation';
  return detail && inputValidationCodes.has(detail) ? detail : 'REQUEST_REJECTED';
}

export function videoRouterRefusalMessage(failure: VideoRouterSubmitError) {
  if (rateLimits.has(failure.code)) return generationIssues.busy.en;
  if (capabilityRefusals.has(failure.code) && failure.code !== 'no_compatible_provider') return generationIssues.unsupported.en;
  if (failure.code === 'REFERENCE_INVALID') return generationIssues.reference.en;
  return getKnownGenerationFailureMessage({ failureCode: failure.code }) ??
    (failure.outcome === 'invalid' ? generationIssues.declined.en : generationIssues.submissionUnavailable.en);
}

function rejectSubmission(status: number, body: Record<string, unknown>): never {
  const code = record(body.error).code;
  if (refusedBeforeSubmission(status, code)) {
    throw new VideoRouterSubmitError('refused', code);
  }
  if ((status === 400 || status === 422 || status === 403) && typeof code === 'string') {
    throw new VideoRouterSubmitError('invalid', invalidSubmissionCode(body));
  }
  throw new VideoRouterSubmitError('uncertain', 'SUBMISSION_UNCONFIRMED');
}
const statuses = { queued: 'queued', in_progress: 'running', completed: 'completed', failed: 'failed',
  canceled: 'failed', cancelled: 'failed' } as const;

export function createPinnedVideoRouterClient(key = process.env.VIDEOROUTER_API_KEY, fetcher = fetch) {
  async function request(path: string, body?: object) {
    if (!key?.trim()) throw new VideoRouterSubmitError('refused', 'VIDEOROUTER_UNCONFIGURED');
    const response = await fetcher('https://videorouter.sh/v1/' + path, {
      method: body ? 'POST' : 'GET', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000),
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, data: record(await response.json().catch(() => null)) };
  }
  return {
    async createVideo(pinned: PinnedVideoRequest): Promise<NormalizedVideoProviderTask> {
      const { body, hostModel, maximumUsd } = pinned;
      if (!amount(maximumUsd) || body.provider.only.length !== 1 || body.provider.allow_fallbacks !== false ||
          body.strict_duration !== true || !body.model.endsWith('/' + body.provider.only[0]) ||
          (!body.aspect_ratio && !body.start_image_url) || (body.end_image_url && !body.start_image_url) ||
          (body.start_image_url && body.input_references?.length)) {
        throw new VideoRouterSubmitError('refused', 'UNSUPPORTED_PILOT_INPUT');
      }
      // The quote does not render. Only this phase may hand off after a lost response.
      const quote = await request('pricing/estimate', { ...body, type: 'video' }).catch(() => null);
      const quoteError = record(quote?.data.error).code;
      if (quote && refusedBeforeSubmission(quote.status, quoteError)) {
        throw new VideoRouterSubmitError('refused', quoteError);
      }
      if (quote && [400, 403, 422].includes(quote.status) && quoteError !== 'missing_scope') {
        throw new VideoRouterSubmitError('invalid', invalidSubmissionCode(quote.data));
      }
      const price = quote?.data;
      const shape = record(price?.assumptions);
      if (quote?.status !== 200 || price?.object !== 'pricing.estimate' || price.type !== 'video' ||
          price.currency !== 'USD' || !confirmsExactRequest(price.request_check, pinned) || ![hostModel, body.model].includes(String(price.model)) ||
          shape.duration_secs !== body.duration_secs || String(shape.resolution).toLowerCase() !== body.resolution ||
          (shape.reference_images ?? 0) !== (body.input_references?.length ?? 0) || (body.aspect_ratio && shape.aspect_ratio !== body.aspect_ratio) ||
          !amount(price.estimated_cost_usd) || !amount(price.max_cost_usd) ||
          price.max_cost_usd < price.estimated_cost_usd || price.max_cost_usd > maximumUsd) {
        throw new VideoRouterSubmitError('refused', 'VIDEOROUTER_QUOTE_UNAVAILABLE');
      }
      const { status, data } = await request('videos', body).catch(() => {
        throw new VideoRouterSubmitError('uncertain', 'SUBMISSION_UNCONFIRMED');
      });
      if (taskId(data.id)) return { providerJobId: data.id, status: 'queued', rawStatus: 'submitted', videoUrl: null,
        usage: null, message: null, raw: { id: data.id, httpStatus: status, hostModel, quotedUsd: price.estimated_cost_usd, quotedMaxUsd: price.max_cost_usd } };
      if (data.id != null || data.data != null || data.request_id != null || data.task_id != null) {
        throw new VideoRouterSubmitError('uncertain', 'UNRECOGNIZED_ACK');
      }
      return rejectSubmission(status, data);
    },
    async getTask(id: string): Promise<NormalizedVideoProviderTask> {
      if (!taskId(id)) throw new Error('Invalid VideoRouter job ID');
      const { status: http, data } = await request('videos/' + encodeURIComponent(id));
      const rawStatus = data.status;
      if (http !== 200 || data.id !== id || typeof rawStatus !== 'string' || !Object.hasOwn(statuses, rawStatus)) {
        throw new Error('VideoRouter poll unavailable');
      }
      const status = statuses[rawStatus as keyof typeof statuses];
      // Failure with an output contradicts the poll contract. Recheck the same owner before settlement.
      if (status === 'failed' && [data.data, data.output, data.outputs, data.video_url, data.output_url].some(
        value => value != null && !(Array.isArray(value) && value.length === 0),
      )) {
        throw new Error('VideoRouter returned conflicting output and failure');
      }
      const url = Array.isArray(data.data) ? record(data.data[0]).url : null;
      const videoUrl = typeof url === 'string' && url.startsWith('https://') ? url : null;
      if (status === 'completed' && !videoUrl) throw new Error('VideoRouter output pending');
      const cost = amount(data.cost_usd) ? data.cost_usd : null;
      const errorCode = rawStatus === 'failed' ? terminalErrorCode(data) : null;
      return { providerJobId: id, status, rawStatus, videoUrl, usage: null, providerCostUsd: cost,
        ...(errorCode ? { errorCode } : {}),
        message: status === 'failed' ? getKnownGenerationFailureMessage({ failureCode: errorCode }) ?? getGenerationFailureFallbackMessage() : null,
        raw: { id, status: rawStatus, cost_usd: cost, ...(errorCode ? { errorCode } : {}) } };
    },
  };
}
