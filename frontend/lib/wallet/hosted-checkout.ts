import type { WalletAnalyticsJourney } from '@/lib/analytics/journey-contract';
import { checkoutPublishableKey } from './stripe-checkout-binding';

export type HostedWalletCheckoutFailureReason =
  | 'checkout_paused'
  | 'checkout_payment_pending'
  | 'authentication'
  | 'validation'
  | 'network'
  | 'stripe'
  | 'unknown';

export type HostedWalletCheckoutInput = {
  amountCents: number;
  currency: string;
  locale: string;
  accessToken: string | null;
  captchaToken?: string;
  captchaSiteKey?: string;
  gaClientId?: string | null;
  gaSessionId?: string | null;
  analyticsJourney?: WalletAnalyticsJourney | null;
};

export type HostedWalletCheckoutResult =
  | {
      kind: 'ready';
      url: string | null;
      sessionId: string | null;
      checkoutAttemptId: number | null;
      publishableKey?: string;
    }
  | { kind: 'captcha_required' }
  | { kind: 'rate_limited'; retryAfterSeconds: number | null }
  | {
      kind: 'failed';
      reason: HostedWalletCheckoutFailureReason;
      checkoutAttemptId: number | null;
    };

export type HostedCheckoutChallengeState = {
  captchaRequired: boolean;
  captchaToken: string | null;
  captchaError: boolean;
  resetGeneration: number;
};

export type HostedCheckoutChallengeAction =
  | { type: 'reset' }
  | { type: 'captcha_required' }
  | { type: 'captcha_token_changed'; token: string | null }
  | { type: 'captcha_error' }
  | { type: 'checkout_not_redirected'; submittedCaptchaToken: string | null };

const MIN_TOPUP_CENTS = 1000;
const HOSTED_CHECKOUT_TIMEOUT_MS = 30_000;

export function createHostedCheckoutChallengeState(): HostedCheckoutChallengeState {
  return {
    captchaRequired: false,
    captchaToken: null,
    captchaError: false,
    resetGeneration: 0,
  };
}

export function hostedCheckoutChallengeReducer(
  state: HostedCheckoutChallengeState,
  action: HostedCheckoutChallengeAction
): HostedCheckoutChallengeState {
  switch (action.type) {
    case 'reset':
      return {
        ...createHostedCheckoutChallengeState(),
        resetGeneration: state.resetGeneration + 1,
      };
    case 'captcha_required':
      return {
        captchaRequired: true,
        captchaToken: null,
        captchaError: false,
        resetGeneration: state.resetGeneration + 1,
      };
    case 'captcha_token_changed':
      return {
        ...state,
        captchaToken: action.token,
        captchaError: action.token ? false : state.captchaError,
      };
    case 'captcha_error':
      return {
        ...state,
        captchaToken: null,
        captchaError: true,
      };
    case 'checkout_not_redirected':
      if (!action.submittedCaptchaToken) return state;
      return {
        captchaRequired: true,
        captchaToken: null,
        captchaError: false,
        resetGeneration: state.resetGeneration + 1,
      };
  }
}

export function createHostedCheckoutSubmissionGuard() {
  let active = false;
  return {
    tryStart(): boolean {
      if (active) return false;
      active = true;
      return true;
    },
    finish(): void {
      active = false;
    },
  };
}

function normalizeAttemptId(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function normalizeRetryAfter(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.ceil(parsed) : null;
}

function failureReasonForStatus(status: number): HostedWalletCheckoutFailureReason {
  if (status === 401) return 'authentication';
  if (status === 400 || status === 422) return 'validation';
  return 'unknown';
}

export async function requestHostedWalletCheckout(
  input: HostedWalletCheckoutInput,
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<HostedWalletCheckoutResult> {
  const currency = input.currency.trim().toUpperCase();
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents < MIN_TOPUP_CENTS) {
    return { kind: 'failed', reason: 'validation', checkoutAttemptId: null };
  }
  if (!/^[A-Z]{3}$/.test(currency)) {
    return { kind: 'failed', reason: 'validation', checkoutAttemptId: null };
  }

  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (input.accessToken) {
    headers.set('Authorization', `Bearer ${input.accessToken}`);
  }

  const networkFailure: HostedWalletCheckoutResult = { kind: 'failed', reason: 'network', checkoutAttemptId: null };
  if (signal?.aborted) return networkFailure;
  const controller = new AbortController();
  let cancel!: (result: HostedWalletCheckoutResult) => void;
  const cancelled = new Promise<HostedWalletCheckoutResult>(resolve => { cancel = resolve; });
  const abort = () => {
    controller.abort();
    cancel(networkFailure);
  };
  signal?.addEventListener('abort', abort, { once: true });
  // Race the whole operation: an injected transport or body reader may ignore abort.
  const timeout = setTimeout(abort, HOSTED_CHECKOUT_TIMEOUT_MS);
  const request = async (): Promise<HostedWalletCheckoutResult> => {
    const response = await fetchImpl('/api/wallet', {
      method: 'POST',
      headers,
      credentials: 'include',
      signal: controller.signal,
      body: JSON.stringify({
        amountCents: input.amountCents,
        currency: currency.toLowerCase(),
        locale: input.locale,
        ...(input.captchaToken ? { captchaToken: input.captchaToken } : {}),
        ...(input.captchaSiteKey ? { captchaSiteKey: input.captchaSiteKey } : {}),
        ...(input.gaClientId ? { gaClientId: input.gaClientId } : {}),
        ...(input.gaSessionId ? { gaSessionId: input.gaSessionId } : {}),
        ...(input.analyticsJourney ? { analyticsJourney: input.analyticsJourney } : {}),
      }),
    });
    if (controller.signal.aborted) return networkFailure;
    const payload = await response.json().catch(() => null);
    if (controller.signal.aborted) return networkFailure;

    if (!response.ok) {
      if (payload?.captchaRequired === true) {
        return { kind: 'captcha_required' };
      }
      if (response.status === 429) {
        return {
          kind: 'rate_limited',
          retryAfterSeconds: normalizeRetryAfter(payload?.retryAfterSeconds),
        };
      }
      return {
        kind: 'failed',
        reason: payload?.code === 'checkout_paused' || payload?.code === 'checkout_payment_pending'
          ? payload.code : failureReasonForStatus(response.status),
        checkoutAttemptId: normalizeAttemptId(payload?.checkoutAttemptId),
      };
    }

    const url = typeof payload?.url === 'string' && payload.url.trim() ? payload.url.trim() : null;
    const sessionId = typeof payload?.id === 'string' && payload.id.trim() ? payload.id.trim() : null;
    const checkoutAttemptId = normalizeAttemptId(payload?.checkoutAttemptId);
    if (!url && !sessionId) {
      return { kind: 'failed', reason: 'unknown', checkoutAttemptId };
    }
    const publishableKey = checkoutPublishableKey(payload?.publishableKey);
    if (!url && publishableKey === null) return { kind: 'failed', reason: 'stripe', checkoutAttemptId };
    return { kind: 'ready', url, sessionId, checkoutAttemptId, ...(publishableKey ? { publishableKey } : {}) };
  };
  try {
    return await Promise.race([request(), cancelled]);
  } catch {
    return networkFailure;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}
