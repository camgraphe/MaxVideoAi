const reasons: Record<string, string> = {
  reference_download_failed: 'The host could not download a reference image. Check the link requests for this attempt.',
  REFERENCE_ACCESS_FAILED: 'Reference access could not be prepared. Check storage access.',
  REFERENCE_INVALID: 'A reference was unavailable. Check the media and its ownership.',
  VIDEOROUTER_UNCONFIGURED: 'VideoRouter credentials were unavailable.',
  VIDEOROUTER_QUOTE_UNAVAILABLE: 'The host did not confirm the requested settings and purchase ceiling.',
  invalid_api_key: 'The supplier rejected the configured API key.',
  missing_scope: 'The supplier key lacks the required permission.',
  no_compatible_provider: 'The selected host could not accept these generation settings.',
  concurrency_limit: 'The supplier concurrent-task limit was reached.',
  rpm_limit: 'The supplier request-rate limit was reached.',
  PURCHASE_CEILING: 'No compatible route fit the purchase ceiling.',
  insufficient_credits: 'The supplier reported insufficient credit. Check the supplier balance.',
  insufficient_provider_credits: 'The supplier reported insufficient credit. Check the supplier balance.',
  spend_cap_exceeded: 'The supplier spend cap was reached.',
  SUBMISSION_UNCONFIRMED: 'The acknowledgement was lost. Verify the supplier task before retrying.',
  UNRECOGNIZED_ACK: 'The acknowledgement could not be matched to a task. Verify it with the supplier.',
  REQUEST_REJECTED: 'The supplier rejected the request. Review the input requirements.',
  prompt_blocked: 'The safety check rejected the input prompt.',
  reference_image_blocked: 'The safety check rejected an input image.',
  missing_image_reference: 'The request referred to an image that was not attached.',
  identical_keyframes: 'The first and last frames used the same image.',
  invalid_middle_frame_time: 'The middle frame time coincided with the first or last frame or was outside the clip.',
  reference_audio_blocked: 'The safety check rejected an input audio file.',
  reference_video_blocked: 'The safety check rejected an input video.',
  output_video_blocked: 'The safety check rejected the generated video.',
  output_image_blocked: 'The safety check rejected a generated image.',
  content_policy_violation: 'The supplier blocked the request during safety checks without identifying the flagged content.',
  internal_error: 'The supplier reported an internal service error.',
  internal_server_error: 'The supplier reported an internal service error.',
  service_unavailable: 'The supplier reported that its service was unavailable.',
  moderation: 'The supplier rejected the content under its policy.',
  invalid: 'The supplier rejected the request.',
  invalid_request: 'The supplier reported invalid input.',
  refused: 'The supplier declined the submission.',
  polling_stalled: 'Provider status could not be confirmed. Reconcile the existing task.',
  uncertain: 'Submission is unconfirmed. Reconcile the existing task before retrying.',
  auth_error: 'The supplier rejected the credentials.',
  billing_or_access: 'Check the supplier balance and account permissions.',
  region_mismatch: 'The supplier rejected the configured region.',
  rate_limit: 'The supplier rate limit was reached.',
  timeout: 'The supplier request timed out.',
  fal_submit_failed: 'Fal submission failed.',
  fal_fallback_failed: 'The Fal fallback failed.',
  provider_terminal_failure: 'The supplier reported a terminal failure.',
};

type MediaLinkAccess = { reference: number; method: 'HEAD' | 'GET'; range: boolean; status: number; observedAt: string };
export type RoutingAttempt = {
  index: number;
  provider: string;
  status: string;
  reason: string | null;
  fallbackProvider: string | null;
  fallbackStatus: string | null;
  linkCount: number | null;
  mediaAccess: MediaLinkAccess[];
};

export type AttemptEvidence = Pick<RoutingAttempt, 'index' | 'provider' | 'status' | 'fallbackProvider' | 'fallbackStatus'> & {
  errorCode: string | null;
  errorClass: string | null;
  signedRedirect: boolean;
  linkCount: unknown;
  mediaAccess: unknown;
};

function mediaLinkAccess(value: unknown): MediaLinkAccess | null {
  if (value === null || typeof value !== 'object') return null;
  const { reference, method, range, status, observedAt } = value as Record<string, unknown>;
  if (typeof reference !== 'number' || !Number.isSafeInteger(reference) || reference < 1 ||
      (method !== 'HEAD' && method !== 'GET') || typeof range !== 'boolean' ||
      typeof status !== 'number' || !Number.isInteger(status) || status < 100 || status > 599 ||
      typeof observedAt !== 'string' || !Number.isFinite(Date.parse(observedAt))) return null;
  return { reference, method, range, status, observedAt: new Date(observedAt).toISOString() };
}

export function projectRoutingAttempt(evidence: AttemptEvidence): RoutingAttempt {
  const { index, provider, status, errorCode, errorClass, fallbackProvider, fallbackStatus } = evidence;
  const knownReason = [errorCode, errorClass].find(key => key != null && Object.hasOwn(reasons, key));
  const reason = knownReason ? reasons[knownReason] : status === 'failed' ? 'No specific failure reason was recorded.' : null;
  const linkCount = evidence.signedRedirect && typeof evidence.linkCount === 'number' &&
    Number.isSafeInteger(evidence.linkCount) && evidence.linkCount > 0 ? evidence.linkCount : null;
  const mediaAccess = Array.isArray(evidence.mediaAccess)
    ? evidence.mediaAccess.slice(-32).map(mediaLinkAccess).filter((hit): hit is MediaLinkAccess => hit !== null) : [];
  return { index, provider, status, reason, fallbackProvider, fallbackStatus, linkCount, mediaAccess };
}
