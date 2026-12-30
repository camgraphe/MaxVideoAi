'use client';

import type { Stripe } from '@stripe/stripe-js';
import { useCallback, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { AppLocale } from '@/i18n/locales';
import { recordCheckoutInteractionEvent, type CheckoutInteractionSource } from '@/lib/analytics/checkout-interaction-events';
import { readGa4CheckoutContext } from '@/lib/analytics/ga-session-browser';
import { readWalletAnalyticsJourney } from '@/lib/analytics/journey-browser';
import {
  beginHostedWalletCheckoutAttempt,
  clearPendingWalletCheckoutReturn,
  persistPendingWalletCheckoutReturn,
  type WalletCheckoutReturnTarget,
} from '@/lib/wallet/checkout-return';
import {
  createHostedCheckoutChallengeState,
  createHostedCheckoutSubmissionGuard,
  hostedCheckoutChallengeReducer,
  requestHostedWalletCheckout,
  type HostedWalletCheckoutFailureReason,
} from '@/lib/wallet/hosted-checkout';

const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? '';
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';

type LegacyCheckoutStripe = Stripe & {
  redirectToCheckout?: (params: { sessionId: string }) => Promise<{ error?: { message?: string } }>;
};

type CheckoutEventContext = {
  amountCents: number;
  currency: string;
};

type CheckoutFailureContext = CheckoutEventContext & {
  reason: HostedWalletCheckoutFailureReason;
};

type UseHostedWalletCheckoutOptions = {
  accountId: string | null;
  accessToken: string | null;
  amountCents: number;
  currency: string;
  locale: AppLocale;
  source: CheckoutInteractionSource;
  returnTarget?: WalletCheckoutReturnTarget;
  stripePromise?: Promise<Stripe | null> | null;
  onStarted: (context: CheckoutEventContext) => void;
  onFailed: (context: CheckoutFailureContext) => void;
  onRateLimited: (retryAfterSeconds: number | null) => void;
};

export function useHostedWalletCheckout({
  accountId,
  accessToken,
  amountCents,
  currency,
  locale,
  source,
  returnTarget,
  stripePromise: suppliedStripePromise,
  onStarted,
  onFailed,
  onRateLimited,
}: UseHostedWalletCheckoutOptions) {
  const [submission, setSubmission] = useState<'idle' | 'submitting' | 'redirecting'>('idle');
  const [challengeState, dispatchChallenge] = useReducer(
    hostedCheckoutChallengeReducer,
    undefined,
    createHostedCheckoutChallengeState
  );
  const [failureReason, setFailureReason] = useState<HostedWalletCheckoutFailureReason | null>(null);
  const [retryAfterSeconds, setRetryAfterSeconds] = useState<number | null>(null);
  const captchaTokenRef = useRef<string | null>(null);
  const submissionGuardRef = useRef(createHostedCheckoutSubmissionGuard());
  // Token/callback refreshes for the same account do not retire a payment attempt.
  const scope = useMemo(() => ({ accountId, amountCents, currency, locale, source, returnTarget, suppliedStripePromise }),
    [accountId, amountCents, currency, locale, source, returnTarget, suppliedStripePromise]);
  const committedScopeRef = useRef<object | null>(null);
  const activeAttemptRef = useRef<AbortController | null>(null);
  const retireAttempt = useCallback(() => {
    const previous = activeAttemptRef.current;
    activeAttemptRef.current = null;
    submissionGuardRef.current.finish();
    captchaTokenRef.current = null;
    previous?.abort();
  }, []);
  const stripePromiseRef = useRef<{ key: string; locale: AppLocale; promise: Promise<Stripe | null> } | null>(null);
  const getStripePromise = useCallback(
    (key = PUBLISHABLE_KEY) => {
      if (!key) return null;
      const cached = stripePromiseRef.current;
      if (cached?.key === key && cached.locale === locale) return cached.promise;

      const promise = import('@stripe/stripe-js')
        .then(({ loadStripe }) => loadStripe(key, { locale }))
        .catch(() => null);
      stripePromiseRef.current = { key, locale, promise };
      // A transient failure must not poison retries or evict another account's instance.
      void promise.then(stripe => {
        if (!stripe && stripePromiseRef.current?.promise === promise) stripePromiseRef.current = null;
      });
      return promise;
    },
    [locale]
  );

  const resetCheckout = useCallback(() => {
    retireAttempt();
    setSubmission('idle');
    dispatchChallenge({ type: 'reset' });
    setFailureReason(null);
    setRetryAfterSeconds(null);
  }, [retireAttempt]);

  // Commit-time invalidation also closes the window before passive effects run.
  useLayoutEffect(() => {
    committedScopeRef.current = scope;
    resetCheckout();
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) resetCheckout();
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.removeEventListener('pageshow', handlePageShow);
      committedScopeRef.current = null;
      retireAttempt();
    };
  }, [scope, resetCheckout, retireAttempt]);

  const requireCaptcha = useCallback(() => {
    if (committedScopeRef.current !== scope) return;
    captchaTokenRef.current = null;
    dispatchChallenge({ type: 'captcha_required' });
  }, [scope]);

  const handleCaptchaToken = useCallback((token: string | null) => {
    if (committedScopeRef.current !== scope) return;
    captchaTokenRef.current = token;
    dispatchChallenge({ type: 'captcha_token_changed', token });
  }, [scope]);

  const handleCaptchaError = useCallback(() => {
    if (committedScopeRef.current !== scope) return;
    captchaTokenRef.current = null;
    dispatchChallenge({ type: 'captcha_error' });
  }, [scope]);

  const takeCaptchaToken = useCallback(() => {
    if (committedScopeRef.current !== scope) return null;
    const token = captchaTokenRef.current;
    // Both payment paths claim the same single-use proof synchronously, before
    // awaiting a request. Refresh the widget without discarding a Stripe session.
    if (token) requireCaptcha();
    return token;
  }, [requireCaptcha, scope]);

  const reportFailure = useCallback((reason: HostedWalletCheckoutFailureReason, checkoutAttemptId: number | null) => {
    clearPendingWalletCheckoutReturn();
    setFailureReason(reason);
    recordCheckoutInteractionEvent({
      amountCents,
      checkoutAttemptId,
      eventName: 'hosted_checkout_failed',
      mode: 'hosted',
      source,
      metadata: { currency, failureCategory: reason },
    });
    onFailed({ amountCents, currency, reason });
  }, [amountCents, currency, onFailed, source]);

  const startCheckout = useCallback(async () => {
    if (!accountId || committedScopeRef.current !== scope || !submissionGuardRef.current.tryStart()) return;
    const attempt = new AbortController();
    activeAttemptRef.current = attempt;
    const isCurrent = () => committedScopeRef.current === scope && activeAttemptRef.current === attempt;
    beginHostedWalletCheckoutAttempt();
    setSubmission('submitting');
    setFailureReason(null);
    setRetryAfterSeconds(null);
    recordCheckoutInteractionEvent({
      amountCents,
      eventName: 'hosted_checkout_requested',
      mode: 'hosted',
      source,
      metadata: { currency, locale },
    });
    let navigating = false;
    try {
      const analyticsJourney = readWalletAnalyticsJourney();
      let ga4LookupStatus = 'unobserved';
      const ga4Context = await readGa4CheckoutContext({ onDiagnostic: status => { ga4LookupStatus = status; } });
      if (!isCurrent()) return;
      const submittedCaptchaToken = takeCaptchaToken();
      const result = await requestHostedWalletCheckout({
        amountCents,
        currency,
        locale,
        accessToken,
        captchaToken: submittedCaptchaToken ?? undefined,
        captchaSiteKey: TURNSTILE_SITE_KEY,
        gaClientId: ga4Context.clientId,
        gaSessionId: ga4Context.sessionId,
        analyticsJourney,
      }, fetch, attempt.signal);
      if (!isCurrent()) return;

      if (result.kind === 'captcha_required') {
        requireCaptcha();
        recordCheckoutInteractionEvent({
          amountCents,
          eventName: 'hosted_checkout_captcha_required',
          mode: 'hosted',
          source,
          metadata: { currency },
        });
        return;
      }

      if (result.kind === 'rate_limited') {
        setRetryAfterSeconds(result.retryAfterSeconds);
        recordCheckoutInteractionEvent({
          amountCents,
          eventName: 'hosted_checkout_rate_limited',
          mode: 'hosted',
          source,
          metadata: { currency, retryAfterSeconds: result.retryAfterSeconds },
        });
        onRateLimited(result.retryAfterSeconds);
        return;
      }

      if (result.kind === 'failed') {
        reportFailure(result.reason, result.checkoutAttemptId);
        return;
      }

      onStarted({ amountCents, currency });
      if (!isCurrent()) return;
      recordCheckoutInteractionEvent({
        amountCents,
        checkoutAttemptId: result.checkoutAttemptId,
        eventName: 'hosted_checkout_redirecting',
        mode: 'hosted',
        source,
        stripeCheckoutSessionId: result.sessionId,
        metadata: {
          currency,
          redirectMethod: result.url ? 'url' : 'stripe_js',
          ga4LookupStatus,
        },
      });

      if (result.url) {
        if (returnTarget) persistPendingWalletCheckoutReturn(returnTarget);
        dispatchChallenge({ type: 'reset' });
        window.location.href = result.url;
        navigating = true;
        setSubmission('redirecting');
        return;
      }

      if (result.sessionId) {
        // A session-bound key takes precedence over the page's default Stripe instance.
        let stripePromise = suppliedStripePromise;
        if (result.publishableKey) {
          stripePromise = getStripePromise(result.publishableKey);
        } else if (stripePromise === undefined) {
          stripePromise = getStripePromise();
        }
        if (stripePromise) {
          const stripe = (await stripePromise) as LegacyCheckoutStripe | null;
          if (!isCurrent()) return;
          if (stripe?.redirectToCheckout) {
            if (returnTarget) persistPendingWalletCheckoutReturn(returnTarget);
            setSubmission('redirecting');
            const redirectResult = await stripe.redirectToCheckout({ sessionId: result.sessionId });
            if (!isCurrent()) return;
            if (redirectResult && !redirectResult.error) {
              navigating = true;
              return;
            }
          }
        }
      }
      reportFailure('stripe', result.checkoutAttemptId);
    } catch {
      if (isCurrent()) reportFailure('stripe', null);
    } finally {
      if (isCurrent() && !navigating) {
        activeAttemptRef.current = null;
        submissionGuardRef.current.finish();
        setSubmission('idle');
      }
    }
  }, [
    accountId,
    accessToken,
    amountCents,
    currency,
    getStripePromise,
    suppliedStripePromise,
    locale,
    onRateLimited,
    onStarted,
    reportFailure,
    requireCaptcha,
    returnTarget,
    scope,
    source,
    takeCaptchaToken,
  ]);

  return {
    captchaError: challengeState.captchaError,
    captchaRequired: challengeState.captchaRequired,
    captchaResetGeneration: challengeState.resetGeneration,
    captchaToken: challengeState.captchaToken,
    failureReason,
    handleCaptchaError,
    handleCaptchaToken,
    isSubmitting: submission !== 'idle',
    isRedirecting: submission === 'redirecting',
    requireCaptcha,
    resetCheckout,
    retryAfterSeconds,
    startCheckout,
    takeCaptchaToken,
  };
}
