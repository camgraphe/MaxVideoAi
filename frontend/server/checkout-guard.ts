import { createHash, createHmac } from 'crypto';
import { query } from '@/lib/db';
import { CHECKOUT_GUARD_LIMITS as limits } from '@/server/checkout-guard-policy';
import { getTurnstileConfiguration, selectTurnstileWidget } from '@/server/turnstile-widgets';

const TURNSTILE_SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const CHECKOUT_GUARD_HASH_FALLBACK = 'maxvideoai-checkout-guard-local-fallback';

export type CheckoutGuardMode = 'hosted' | 'express_checkout';
export type CheckoutGuardAction = 'allow' | 'captcha_required' | 'rate_limited';

export type CheckoutGuardDecision = {
  action: CheckoutGuardAction;
  reason: string;
  retryAfterSeconds: number | null;
};

type CheckoutGuardCounts = {
  userAttempts15m: number;
  userAttempts1h: number;
  ipAttempts15m: number;
  userFailedCardLimits30m: number;
};

type EvaluateWalletCheckoutGuardParams = {
  userId: string;
  clientIp: string | null;
  amountCents: number;
  mode: CheckoutGuardMode;
  hasCompletedTopUp: boolean;
  isPresetTopupTier: boolean;
  captchaToken?: string | null;
  captchaSiteKey?: unknown;
  metadata?: Record<string, unknown>;
};

export type WalletCheckoutGuardResult = CheckoutGuardDecision & {
  attemptId: number;
  captchaConfigured: boolean;
  captchaPassed: boolean;
};

type CheckoutAttemptRow = {
  id: number | string;
};

type CheckoutAttemptCountRow = {
  user_attempts_15m: number | string | null;
  user_attempts_1h: number | string | null;
  ip_attempts_15m: number | string | null;
  user_failed_card_limits_30m: number | string | null;
};

type TurnstileSiteverifyResponse = {
  success?: boolean;
  challenge_ts?: string;
  hostname?: string;
  'error-codes'?: string[];
  action?: string;
  cdata?: string;
};

export function classifyCheckoutGuardDecision({
  hasCompletedTopUp,
  isPresetTopupTier,
  captchaConfigured,
  captchaPassed,
  userAttempts15m,
  userAttempts1h,
  ipAttempts15m,
  userFailedCardLimits30m = 0,
}: {
  hasCompletedTopUp: boolean;
  isPresetTopupTier: boolean;
  captchaConfigured: boolean;
  captchaPassed: boolean;
  userAttempts15m: number;
  userAttempts1h: number;
  ipAttempts15m: number;
  userFailedCardLimits30m?: number;
}): CheckoutGuardDecision {
  if (ipAttempts15m >= limits.ipHard) {
    return { action: 'rate_limited', reason: 'ip_window_hard_limit', retryAfterSeconds: limits.windowSeconds };
  }

  if (userFailedCardLimits30m > 0) {
    return {
      action: 'rate_limited',
      reason: 'failed_card_attempt_cooldown',
      retryAfterSeconds: limits.failedCardCooldownSeconds,
    };
  }

  if (!hasCompletedTopUp && userAttempts15m >= (captchaConfigured ? limits.firstTopupWithCaptcha : limits.firstTopupWithoutCaptcha)) {
    return { action: 'rate_limited', reason: 'first_topup_user_hard_limit', retryAfterSeconds: limits.windowSeconds };
  }

  if (hasCompletedTopUp && userAttempts1h >= limits.returningHard) {
    return { action: 'rate_limited', reason: 'returning_user_hard_limit', retryAfterSeconds: limits.returningWindowSeconds };
  }

  const softReason =
    !hasCompletedTopUp && !isPresetTopupTier
      ? 'first_topup_custom_amount'
      : !hasCompletedTopUp && userAttempts15m >= limits.firstTopupCaptcha
        ? 'first_topup_user_window'
        : ipAttempts15m >= limits.ipCaptcha
          ? 'ip_window'
          : hasCompletedTopUp && userAttempts1h >= limits.returningCaptcha
            ? 'returning_user_window'
            : null;

  if (!softReason) {
    return { action: 'allow', reason: 'under_limits', retryAfterSeconds: null };
  }

  if (captchaPassed) {
    return { action: 'allow', reason: 'captcha_passed', retryAfterSeconds: null };
  }

  if (!captchaConfigured) {
    return { action: 'allow', reason: 'captcha_unconfigured_bypass', retryAfterSeconds: null };
  }

  return { action: 'captcha_required', reason: softReason, retryAfterSeconds: null };
}

export function isCheckoutCaptchaConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return getTurnstileConfiguration(env).kind === 'ready';
}

export function resolveCheckoutClientIp(headers: Headers): string | null {
  const candidates = [
    headers.get('cf-connecting-ip'),
    headers.get('x-real-ip'),
    headers.get('x-vercel-forwarded-for'),
    headers.get('x-forwarded-for')?.split(',')[0],
  ];
  const candidate = candidates.find((value) => value?.trim());
  return candidate?.trim() ?? null;
}

export function hashCheckoutIp(ip: string | null): string {
  const normalizedIp = ip?.trim() || 'unknown';
  const secret =
    process.env.CHECKOUT_GUARD_HASH_SECRET?.trim() ||
    process.env.STRIPE_WEBHOOK_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    CHECKOUT_GUARD_HASH_FALLBACK;
  return createHmac('sha256', secret).update(normalizedIp).digest('hex');
}

async function fetchCheckoutGuardCounts(userId: string, ipHash: string): Promise<CheckoutGuardCounts> {
  const rows = await query<CheckoutAttemptCountRow>(
    `SELECT
       COUNT(*) FILTER (
         WHERE user_id = $1
           AND stripe_checkout_session_id IS NOT NULL
           AND created_at >= NOW() - INTERVAL '15 minutes'
       ) AS user_attempts_15m,
       COUNT(*) FILTER (
         WHERE user_id = $1
           AND stripe_checkout_session_id IS NOT NULL
           AND created_at >= NOW() - INTERVAL '1 hour'
       ) AS user_attempts_1h,
       COUNT(*) FILTER (
         WHERE ip_hash = $2
           AND stripe_checkout_session_id IS NOT NULL
           AND created_at >= NOW() - INTERVAL '15 minutes'
       ) AS ip_attempts_15m,
       (
         SELECT COUNT(*)::int
           FROM checkout_interaction_events event
          WHERE event.user_id = $1
            AND (event.event_name = 'stripe_failed_card_cooldown_started'
               OR (event.event_name = 'stripe_checkout_session_expired_for_failed_cards'
                 AND event.metadata->>'cooldown_started_separately' IS DISTINCT FROM 'true'))
            AND event.created_at >= NOW() - INTERVAL '30 minutes'
       ) AS user_failed_card_limits_30m
       FROM checkout_attempts`,
    [userId, ipHash]
  );

  const row = rows[0];
  return {
    userAttempts15m: Number(row?.user_attempts_15m ?? 0),
    userAttempts1h: Number(row?.user_attempts_1h ?? 0),
    ipAttempts15m: Number(row?.ip_attempts_15m ?? 0),
    userFailedCardLimits30m: Number(row?.user_failed_card_limits_30m ?? 0),
  };
}

async function verifyTurnstileToken(token: string, clientIp: string | null, secret: string): Promise<{ success: boolean; errorCodes: string[] }> {
  const formData = new FormData();
  formData.append('secret', secret);
  formData.append('response', token);
  if (clientIp) {
    formData.append('remoteip', clientIp);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(TURNSTILE_SITEVERIFY_URL, {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });
    const payload = (await response.json().catch(() => null)) as TurnstileSiteverifyResponse | null;
    if (!response.ok || !payload?.success) {
      return { success: false, errorCodes: payload?.['error-codes'] ?? ['siteverify-failed'] };
    }
    return { success: true, errorCodes: [] };
  } catch (error) {
    return { success: false, errorCodes: [error instanceof Error ? error.name : 'siteverify-error'] };
  } finally {
    clearTimeout(timeout);
  }
}

async function isTurnstileTokenConsumed(tokenHash: string): Promise<boolean> {
  const rows = await query<CheckoutAttemptRow>(
    `SELECT id FROM checkout_attempts
      WHERE captcha_passed IS TRUE
        AND metadata ? 'turnstileTokenHash'
        AND metadata ->> 'turnstileTokenHash' = $1
      LIMIT 1`,
    [tokenHash]
  );
  return rows.length > 0;
}

async function recordCheckoutAttempt({
  userId,
  ipHash,
  amountCents,
  mode,
  outcome,
  captchaRequired,
  captchaPassed,
  reason,
  metadata,
}: {
  userId: string;
  ipHash: string;
  amountCents: number;
  mode: CheckoutGuardMode;
  outcome: string;
  captchaRequired: boolean;
  captchaPassed: boolean;
  reason: string;
  metadata: Record<string, unknown>;
}): Promise<number | null> {
  // The partial unique index arbitrates simultaneous claims across processes.
  // Tokenless/failed attempts retain their existing schema compatibility.
  const tokenClaim = captchaPassed && typeof metadata.turnstileTokenHash === 'string'
    ? `ON CONFLICT ((metadata ->> 'turnstileTokenHash'))
         WHERE captcha_passed IS TRUE AND metadata ? 'turnstileTokenHash'
       DO NOTHING`
    : '';
  const rows = await query<CheckoutAttemptRow>(
    `INSERT INTO checkout_attempts (
       user_id,
       ip_hash,
       amount_cents,
       mode,
       outcome,
       captcha_required,
       captcha_passed,
       reason,
       metadata
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
     ${tokenClaim}
     RETURNING id`,
    [
      userId,
      ipHash,
      amountCents,
      mode,
      outcome,
      captchaRequired,
      captchaPassed,
      reason,
      JSON.stringify(metadata),
    ]
  );
  return rows[0] ? Number(rows[0].id) : null;
}

export async function evaluateWalletCheckoutGuard(
  params: EvaluateWalletCheckoutGuardParams
): Promise<WalletCheckoutGuardResult> {
  const ipHash = hashCheckoutIp(params.clientIp);
  const counts = await fetchCheckoutGuardCounts(params.userId, ipHash);
  const configuration = getTurnstileConfiguration();
  const captchaConfigured = configuration.kind === 'ready';
  const widget = selectTurnstileWidget(configuration, params.captchaSiteKey);
  const configurationError = configuration.kind === 'invalid';
  const widgetMismatch = captchaConfigured && !widget;
  const captchaToken = params.captchaToken?.trim() ?? '';
  const tokenHash = captchaToken && captchaConfigured
    ? createHash('sha256').update(captchaToken).digest('hex')
    : null;
  const tokenConsumed = tokenHash ? await isTurnstileTokenConsumed(tokenHash) : false;
  let verification = tokenConsumed
    ? { success: false, errorCodes: ['local-token-replay'] }
    : captchaToken && widget
      ? await verifyTurnstileToken(captchaToken, params.clientIp, widget.secret)
      : { success: false, errorCodes: [] };

  let decision = classifyCheckoutGuardDecision({
    hasCompletedTopUp: params.hasCompletedTopUp,
    isPresetTopupTier: params.isPresetTopupTier,
    captchaConfigured: captchaConfigured || configurationError,
    captchaPassed: verification.success,
    ...counts,
  });
  if (tokenConsumed && decision.action !== 'rate_limited') {
    decision = { action: 'captcha_required', reason: 'captcha_token_replayed', retryAfterSeconds: null };
  } else if ((configurationError || widgetMismatch) && decision.action !== 'rate_limited') {
    decision = { action: 'captcha_required', reason: configurationError ? 'captcha_configuration_error' : 'captcha_widget_mismatch', retryAfterSeconds: null };
  }
  let outcome =
    decision.action === 'allow'
      ? 'pending'
      : decision.action === 'rate_limited'
        ? 'rate_limited'
        : captchaToken && captchaConfigured && !verification.success
          ? 'captcha_failed'
          : 'captcha_required';

  const persistAttempt = () => recordCheckoutAttempt({
    userId: params.userId,
    ipHash,
    amountCents: params.amountCents,
    mode: params.mode,
    outcome,
    captchaRequired: decision.action === 'captcha_required',
    captchaPassed: verification.success,
    reason: decision.reason,
    metadata: {
      ...params.metadata,
      // Caller metadata must never replace the server-calculated token identity.
      turnstileTokenHash: tokenHash ?? undefined,
      turnstileWidgetGeneration: widget?.generation,
      turnstileSiteKey: widget?.siteKey,
      captchaConfigured,
      turnstileErrors: verification.errorCodes,
      counts,
    },
  });
  let attemptId = await persistAttempt();
  if (attemptId === null && verification.success && tokenHash) {
    // A competing request recorded the same validated token while Siteverify ran.
    verification = { success: false, errorCodes: ['local-token-replay'] };
    if (decision.action !== 'rate_limited') {
      decision = { action: 'captcha_required', reason: 'captcha_token_replayed', retryAfterSeconds: null };
    }
    outcome = decision.action === 'rate_limited' ? 'rate_limited' : 'captcha_failed';
    attemptId = await persistAttempt();
  }
  if (attemptId === null) throw new Error('checkout_attempt_not_recorded');

  return {
    ...decision,
    attemptId,
    captchaConfigured,
    captchaPassed: verification.success,
  };
}

export async function markCheckoutAttemptSessionCreated(attemptId: number, sessionId: string): Promise<void> {
  if (!Number.isFinite(attemptId) || attemptId <= 0) return;
  const rows = await query(
    `UPDATE checkout_attempts
        SET outcome = 'session_created',
            stripe_checkout_session_id = $2
      WHERE id = $1
        AND (outcome = 'pending' OR stripe_checkout_session_id = $2)
      RETURNING id`,
    [attemptId, sessionId]
  );
  if (rows.length === 0) throw new Error('checkout_attempt_not_recorded');
}

export async function markCheckoutAttemptSessionFailed(attemptId: number, reason: string): Promise<void> {
  if (!Number.isFinite(attemptId) || attemptId <= 0) return;
  await query(
    `UPDATE checkout_attempts
        SET outcome = 'session_failed',
            reason = $2
      WHERE id = $1
        AND outcome = 'pending'`,
    [attemptId, reason.slice(0, 240)]
  );
}
