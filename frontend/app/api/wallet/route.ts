import { createWalletDirectPaymentIntent } from '@/server/wallet-direct-checkout';
import { requireCurrentWalletDirectPricingPolicy } from '@/server/pricing/wallet-direct-policy';
import { NextRequest, NextResponse } from 'next/server';
import { query, type TransactionQueryExecutor } from '@/lib/db';
import Stripe from 'stripe';
import { ENV } from '@/lib/env';
import { ensureBillingSchema } from '@/lib/schema';
import { applyMockWalletTopUp } from '@/lib/wallet';
import { getUserPreferredCurrency, normalizeCurrencyCode, resolveCurrency, resolveEnabledCurrencies, type Currency } from '@/lib/currency';
import { convertCents } from '@/lib/exchange';
import { getRouteAuthContext } from '@/lib/supabase-ssr';
import { CONSENT_COOKIE_NAME, parseConsent } from '@/lib/consent';
import { findTopupTier } from '@/config/topupTiers';
import { resolveWalletGa4CheckoutContext } from '@/server/wallet-ga4-session';
import {
  buildWalletTopUpCheckoutSessionParams,
  normalizeWalletTopUpAmountCents,
} from '@/lib/stripe-checkout';
import { defaultLocale, type AppLocale } from '@/i18n/locales';
import { getOrCreateStripeCheckoutCustomerForUser } from '@/server/stripe-customers';
import { buildRestrictedAccountPayload, getActiveAccountRestriction } from '@/server/fraud-cleanup';
import {
  evaluateWalletCheckoutGuard,
  hashCheckoutIp,
  markCheckoutAttemptSessionCreated,
  markCheckoutAttemptSessionFailed,
  resolveCheckoutClientIp,
} from '@/server/checkout-guard';
import { findReusableExpressCheckoutSession } from '@/server/checkout-session-reuse';
import { withCheckoutSessionPreparationLock } from '@/server/checkout-session-coordination';
import { stripeKeyLivemode } from '@/server/stripe-merchant';
import {
  lockWalletSalesControl, selectWalletSalesMerchant, spanishWalletCheckoutCredentials,
  verifySpanishWalletAccount, walletSalesControlEnabled,
} from '@/server/stripe-wallet-sales';
import { canStartCheckoutAfterMerchantChange, previousCheckoutStripe } from '@/server/stripe-wallet-transition';
import { getWalletSummary } from '@/server/wallet-summary';
import { buildCheckoutAttemptAttributionMetadata, buildWalletAttributionMetadata, normalizeWalletAttribution } from '@/server/wallet-attribution';
import { readOpenAIRequestAttribution, openAICheckoutMetadata } from '@/server/openai-conversions-context';
const WALLET_DISPLAY_CURRENCY = 'USD';
const WALLET_DISPLAY_CURRENCY_LOWER = 'usd';
const STRIPE_TAX_CODE_ELECTRONIC_SERVICES = ENV.STRIPE_TAX_CODE_ELECTRONIC_SERVICES ?? 'txcd_10103001';
const STRIPE_API_VERSION = '2023-10-16';
const STRIPE_HOSTED_CHECKOUT_API_VERSION = '2025-02-24.acacia' as Stripe.LatestApiVersion;
const STRIPE_CHECKOUT_ELEMENTS_API_VERSION = '2026-03-25.dahlia' as Stripe.LatestApiVersion;
// Temporary incident measure; review after 48 hours before changing this flag.
const HOSTED_CHECKOUT_BLOCK_AMEX = true;
const CHECKOUT_COPY_BY_LOCALE: Record<
  AppLocale,
  {
    productName: string;
  }
> = {
  en: {
    productName: 'Wallet top-up',
  },
  fr: {
    productName: 'Recharge portefeuille',
  },
  es: {
    productName: 'Recarga de billetera',
  },
};

export const dynamic = 'force-dynamic';
function json(body: unknown, init?: Parameters<typeof NextResponse.json>[1]) {
  const response = NextResponse.json(body, init);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

function decodeCookieValue(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function hasAnalyticsConsent(req: NextRequest): boolean {
  const consentRaw = decodeCookieValue(req.cookies.get(CONSENT_COOKIE_NAME)?.value ?? null);
  const consent = parseConsent(consentRaw);
  return Boolean(consent?.categories.analytics);
}

function normalizeRequestLocale(value: unknown): AppLocale | null {
  if (value === 'fr' || value === 'es' || value === 'en') {
    return value;
  }
  return null;
}

function resolveCheckoutLocale(req: NextRequest, bodyLocale: unknown): AppLocale {
  const explicitLocale = normalizeRequestLocale(bodyLocale);
  if (explicitLocale) return explicitLocale;

  const cookieLocale =
    normalizeRequestLocale(req.cookies.get('NEXT_LOCALE')?.value) ??
    normalizeRequestLocale(req.cookies.get('mv-locale')?.value) ??
    normalizeRequestLocale(req.cookies.get('mvid_locale')?.value);
  if (cookieLocale) return cookieLocale;

  const acceptLanguage = req.headers.get('accept-language') ?? '';
  if (/\bfr\b/i.test(acceptLanguage)) return 'fr';
  if (/\bes\b/i.test(acceptLanguage)) return 'es';
  return defaultLocale;
}

async function resolveAuthenticatedUser(req: NextRequest): Promise<string | null> {
  try {
    const { userId } = await getRouteAuthContext(req);
    return userId;
  } catch {
    // ignore helper errors and fall back
  }
  return null;
}

async function hasCompletedWalletTopUp(userId: string): Promise<boolean> {
  const rows = await query<{ topup_count: number | string }>(
    `SELECT COUNT(*)::int AS topup_count
       FROM app_receipts
      WHERE user_id = $1
        AND type = 'topup'
        AND amount_cents > 0`,
    [userId]
  );
  return Number(rows[0]?.topup_count ?? 0) > 0;
}

export async function GET(req: NextRequest) {
  const userId = await resolveAuthenticatedUser(req);
  if (!userId) return json({ error: 'Unauthorized' }, { status: 401 });

  const databaseConfigured = Boolean(process.env.DATABASE_URL);
  if (!databaseConfigured) {
    return json({ error: 'Database unavailable' }, { status: 503 });
  }
  let preferredCurrency: Currency | null = null;
  try {
    preferredCurrency = await getUserPreferredCurrency(userId);
  } catch (error) {
    console.warn('[wallet] failed to resolve preferred currency', error);
    return json({ error: 'Wallet lookup failed' }, { status: 500 });
  }
  const fallbackResolution = resolveCurrency(req, preferredCurrency ? { preferred_currency: preferredCurrency } : undefined);

  try {
    const summary = await getWalletSummary(userId);
    return json({
      balance: summary.balanceCents / 100,
      currency: summary.currency,
      settlementCurrency: fallbackResolution.currency.toUpperCase(),
      hasCompletedTopUp: summary.hasCompletedTopUp,
    });
  } catch (error) {
    console.warn('[wallet] query failed', error);
    return json({ error: 'Wallet lookup failed' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const userId = await resolveAuthenticatedUser(req);
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const restriction = await getActiveAccountRestriction(userId);
  if (restriction) {
    return NextResponse.json(buildRestrictedAccountPayload(), { status: 403 });
  }

  let useMock = false;
  const databaseConfigured = Boolean(process.env.DATABASE_URL);
  try {
    await ensureBillingSchema();
  } catch (error) {
    console.warn('[wallet] using mock ledger for top-up (schema init failed)', error);
    useMock = true;
  }

  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const analyticsConsentGranted = hasAnalyticsConsent(req);
  const walletGa4Context = resolveWalletGa4CheckoutContext({
    analyticsConsentGranted,
    gaClientCookie: req.cookies.get('_ga')?.value ?? null,
    gaClientId: body.gaClientId,
    gaSessionId: body.gaSessionId,
  });
  const walletAttribution = normalizeWalletAttribution(body.analyticsJourney, analyticsConsentGranted);
  const walletAttributionMetadata = buildWalletAttributionMetadata(walletAttribution);
  // Optional measurement must never prevent checkout if consent/policy lookup is unavailable.
  const openAIMetadata = openAICheckoutMetadata(await readOpenAIRequestAttribution(req).catch(() => null));

  const amountCents = normalizeWalletTopUpAmountCents(body.amountCents);
  if (amountCents === null) {
    return NextResponse.json({ error: 'Invalid top-up amount' }, { status: 400 });
  }
  const requestMode = typeof body.mode === 'string' ? body.mode.trim().toLowerCase() : '';
  const pricingPolicyError = requireCurrentWalletDirectPricingPolicy(req, requestMode, body.membershipTier);
  if (pricingPolicyError) return pricingPolicyError;
  const isExpressCheckoutTopUp = requestMode === 'express_checkout' || requestMode === 'checkout_elements';
  const checkoutLocale = resolveCheckoutLocale(req, body.locale);
  const checkoutCopy = CHECKOUT_COPY_BY_LOCALE[checkoutLocale];

  let preferredCurrency: Currency | null = null;
  if (!useMock && databaseConfigured) {
    preferredCurrency = await getUserPreferredCurrency(userId);
  }
  let currencyResolution = resolveCurrency(req, preferredCurrency ? { preferred_currency: preferredCurrency } : undefined);
  const enabledCurrencies = resolveEnabledCurrencies();
  const requestedCurrency = normalizeCurrencyCode(body.currency);
  if (requestedCurrency && !enabledCurrencies.includes(requestedCurrency)) {
    return NextResponse.json({ error: 'Unsupported currency' }, { status: 400 });
  }
  if (requestedCurrency && enabledCurrencies.includes(requestedCurrency)) {
    currencyResolution = {
      currency: requestedCurrency,
      source: 'manual',
      country: currencyResolution.country,
    };
  }
  const resolvedCurrencyLower = currencyResolution.currency;
  const resolvedCurrencyUpper = resolvedCurrencyLower.toUpperCase();

  if (useMock || !ENV.STRIPE_SECRET_KEY || !databaseConfigured) {
    if (walletSalesControlEnabled || process.env.VERCEL_ENV === 'production') {
      return json({ error: 'checkout_paused', code: 'checkout_paused' }, { status: 503 });
    }
    if (isExpressCheckoutTopUp) {
      return NextResponse.json({ error: 'Express checkout unavailable' }, { status: 503 });
    }
    const balanceCents = applyMockWalletTopUp(userId, amountCents);
    return NextResponse.json({
      ok: true,
      balanceCents,
      currency: WALLET_DISPLAY_CURRENCY,
      settlementCurrency: resolvedCurrencyUpper,
      mock: true,
    });
  }

  const stripeApiVersion =
    requestMode === 'direct'
      ? STRIPE_API_VERSION
      : isExpressCheckoutTopUp
        ? STRIPE_CHECKOUT_ELEMENTS_API_VERSION
        : STRIPE_HOSTED_CHECKOUT_API_VERSION;
  const frenchKey = ENV.STRIPE_SECRET_KEY;
  if (process.env.VERCEL_ENV === 'production' && stripeKeyLivemode(frenchKey) !== true) {
    return json({ error: 'checkout_paused', code: 'checkout_paused' }, { status: 503 });
  }

  let checkoutAttemptId: number | null = null;
  const checkoutClientIp = resolveCheckoutClientIp(req.headers);

  const prepareCheckoutSession = async (executor: TransactionQueryExecutor): Promise<Response> => {
    const control = walletSalesControlEnabled ? await lockWalletSalesControl(executor).catch(() => {
      console.warn('[wallet-checkout] Sales control unavailable');
      return null;
    }) : null;
    const merchantAt = () => walletSalesControlEnabled ? selectWalletSalesMerchant(control, Date.now()) : 'fr';
    const paused = () => json({ error: 'checkout_paused', code: 'checkout_paused' }, { status: 503 });
    const merchant = merchantAt();
    if (merchant === 'paused') return paused();
    if (requestMode === 'direct' && merchant === 'es') {
      return json({ error: 'direct_checkout_unavailable', code: 'direct_checkout_unavailable' }, { status: 503 });
    }
    const spanish = merchant === 'es' ? spanishWalletCheckoutCredentials() : null;
    if (merchant === 'es' && !spanish) return paused();
    const stripe = new Stripe(spanish?.secretKey ?? frenchKey, { apiVersion: stripeApiVersion });
    if (spanish && !await verifySpanishWalletAccount(stripe, spanish).catch(() => {
      console.warn('[wallet-checkout] Spanish account verification unavailable');
      return false;
    })) return paused();
    const livemode = spanish?.livemode ?? stripeKeyLivemode(frenchKey);
    if (walletSalesControlEnabled && livemode === null) return paused();
    if (requestMode === 'direct') {
      if (merchantAt() !== 'fr') return paused();
      return createWalletDirectPaymentIntent({ req, body, stripe, userId, resolvedCurrencyLower, resolvedCurrencyUpper, currencyResolution });
    }

    if (walletSalesControlEnabled && livemode !== null && !await canStartCheckoutAfterMerchantChange({
      stripe: previousCheckoutStripe(merchant), merchant, userId, amountCents, livemode,
    }).catch(() => {
      console.warn('[wallet-checkout] Previous merchant reconciliation unavailable', { merchant });
      return false;
    })) {
      return json({ error: 'checkout_payment_pending', code: 'checkout_payment_pending' }, { status: 409 });
    }
    const scope = { stripeMerchant: merchant, stripeLiveMode: livemode ?? undefined };
    const publicCheckout = spanish ? { publishableKey: spanish.publishableKey } : {};
    // Create a one-off Checkout Session for top-up
    const hasCompletedTopUp = await hasCompletedWalletTopUp(userId);
    const isFirstTopUp = !hasCompletedTopUp;

    // Reuse is also safe for first top-ups: the lookup excludes their active
    // failed-card cooldown, and retains the original attempt and failure history.
    if (isExpressCheckoutTopUp) {
      const reusableSession = await findReusableExpressCheckoutSession(stripe, {
        userId,
        hasCompletedTopUp,
        amountCents,
        attribution: walletAttribution,
        openAIMetadata,
        currency: resolvedCurrencyUpper,
        scope,
      });
      if (reusableSession) {
        if (merchantAt() !== merchant) return paused();
        console.info('[payments] reusable checkout session returned', {
          sessionId: reusableSession.id,
          checkoutUiMode: 'elements',
          amountCents,
          settlementCurrency: resolvedCurrencyUpper,
          userId,
        });
        return NextResponse.json({
          id: reusableSession.id,
          checkoutAttemptId: reusableSession.checkoutAttemptId,
          clientSecret: reusableSession.clientSecret,
          client_secret: reusableSession.clientSecret,
          expiresAt: reusableSession.expiresAt,
          reused: true,
          ...publicCheckout,
        });
      }
    }

    const tier = findTopupTier({ usdAmountCents: amountCents });
    const captchaToken = typeof body.captchaToken === 'string' ? body.captchaToken : null;
    const checkoutGuard = await evaluateWalletCheckoutGuard({
      userId,
      clientIp: checkoutClientIp,
      amountCents,
      mode: isExpressCheckoutTopUp ? 'express_checkout' : 'hosted',
      hasCompletedTopUp,
      isPresetTopupTier: Boolean(tier),
      captchaToken,
      // Only an absent field identifies an old tab; preserve malformed hints for rejection.
      captchaSiteKey: body.captchaSiteKey,
      metadata: {
        currency: resolvedCurrencyUpper,
        locale: checkoutLocale,
        checkoutUiMode: isExpressCheckoutTopUp ? 'elements' : 'hosted',
        amexBlocked: HOSTED_CHECKOUT_BLOCK_AMEX && !isExpressCheckoutTopUp,
        stripe_merchant: merchant,
        stripe_livemode: livemode,
        ...buildCheckoutAttemptAttributionMetadata(walletAttribution),
      },
    });
    checkoutAttemptId = checkoutGuard.attemptId;

    if (checkoutGuard.action === 'captcha_required') {
      return json(
        {
          error: 'captcha_required',
          captchaRequired: true,
          reason: checkoutGuard.reason,
        },
        { status: 403 }
      );
    }

    if (checkoutGuard.action === 'rate_limited') {
      const retryAfterSeconds = checkoutGuard.retryAfterSeconds ?? 900;
      const response = json(
        {
          error: 'too_many_attempts',
          retryAfterSeconds,
        },
        { status: 429 }
      );
      response.headers.set('Retry-After', String(retryAfterSeconds));
      return response;
    }

    const origin = req.headers.get('origin') ?? process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
    if (merchantAt() !== merchant) {
      await markCheckoutAttemptSessionFailed(checkoutGuard.attemptId, 'checkout_paused');
      return paused();
    }
    const stripeCustomer = await getOrCreateStripeCheckoutCustomerForUser(stripe, userId, {
      preferredLocale: checkoutLocale,
      stripeAccount: spanish?.accountId ? { id: spanish.accountId, livemode: spanish.livemode } : undefined,
    });

    const sessionMetadata: Record<string, string> = {
      kind: 'topup',
      stripe_merchant: merchant,
      user_id: userId,
      wallet_currency: WALLET_DISPLAY_CURRENCY,
      wallet_amount_cents: String(amountCents),
      settlement_currency: resolvedCurrencyUpper,
      currency: resolvedCurrencyUpper,
      currency_source: currencyResolution.source,
      checkout_ui_mode: isExpressCheckoutTopUp ? 'elements' : 'hosted',
      first_wallet_topup: String(isFirstTopUp),
      checkout_attempt_id: String(checkoutGuard.attemptId),
      checkout_guard_reason: checkoutGuard.reason,
      checkout_captcha_passed: String(checkoutGuard.captchaPassed),
    };
    Object.assign(sessionMetadata, walletAttributionMetadata);
    Object.assign(sessionMetadata, openAIMetadata);
    sessionMetadata.topup_tier_id = tier?.id ?? 'custom';
    if (tier?.label) {
      sessionMetadata.topup_tier_label = tier.label;
    }
    sessionMetadata.analytics_consent = analyticsConsentGranted ? 'granted' : 'denied';
    if (analyticsConsentGranted) sessionMetadata.ga4_consent_observed_at = new Date().toISOString();
    Object.assign(sessionMetadata, walletGa4Context.metadata);
    if (currencyResolution.country) {
      sessionMetadata.currency_country = currencyResolution.country;
    }
    const fxQuote = await convertCents(
      amountCents,
      WALLET_DISPLAY_CURRENCY_LOWER,
      resolvedCurrencyLower
    );
    const { cents: settlementAmountCents, rate: fxRate, source: fxSource } = fxQuote;
    sessionMetadata.settlement_amount_cents = String(settlementAmountCents);

    const topupRedirectParams = new URLSearchParams({
      amount: (amountCents / 100).toFixed(2),
      amountCents: String(amountCents),
      currency: WALLET_DISPLAY_CURRENCY,
      settlementCurrency: resolvedCurrencyUpper,
      topupTier: sessionMetadata.topup_tier_id ?? 'custom',
    });
    const redirectQuery = `${topupRedirectParams.toString()}&checkoutSessionId={CHECKOUT_SESSION_ID}`;
    const successUrl = `${origin}/billing?status=success&${redirectQuery}`;
    const cancelUrl = `${origin}/billing?status=cancelled&${redirectQuery}`;

    const paymentIntentMetadata: Record<string, string> = {
      ...sessionMetadata,
    };
    const sessionParams = buildWalletTopUpCheckoutSessionParams({
      // Temporary merchant-approved containment; review after 48 hours.
      // The builder applies the filter only to hosted Checkout.
      blockAmexCards: HOSTED_CHECKOUT_BLOCK_AMEX,
      fxQuote,
      currency: resolvedCurrencyLower,
      settlementAmountCents,
      checkoutUiMode: isExpressCheckoutTopUp ? 'elements' : 'hosted',
      successUrl,
      cancelUrl,
      returnUrl: successUrl,
      locale: checkoutLocale,
      productName: checkoutCopy.productName,
      sessionMetadata,
      paymentIntentMetadata,
      productTaxCode: STRIPE_TAX_CODE_ELECTRONIC_SERVICES,
      customer: stripeCustomer.id,
      customerHasShippingAddress: stripeCustomer.hasShippingAddress,
      customerUpdate: {
        address: 'auto',
        name: 'auto',
      },
    });

    if (merchantAt() !== merchant) {
      await markCheckoutAttemptSessionFailed(checkoutGuard.attemptId, 'checkout_paused');
      return paused();
    }
    const session = await stripe.checkout.sessions.create(sessionParams as Stripe.Checkout.SessionCreateParams, {
      idempotencyKey: `wallet-checkout-attempt:${checkoutGuard.attemptId}`,
    });

    await markCheckoutAttemptSessionCreated(checkoutGuard.attemptId, session.id);

    console.info('[payments] checkout session created', {
      sessionId: session.id,
      checkoutUiMode: isExpressCheckoutTopUp ? 'elements' : 'hosted',
      amountCents,
      settlementAmountCents,
      settlementCurrency: resolvedCurrencyUpper,
      currency: WALLET_DISPLAY_CURRENCY,
      fxRate,
      fxSource,
      currencySource: currencyResolution.source,
      currencyCountry: currencyResolution.country ?? null,
      userId,
      mode: 'platform',
    });

    if (isExpressCheckoutTopUp) {
      if (!session.client_secret) {
        throw new Error('missing_checkout_client_secret');
      }
      return NextResponse.json({
        id: session.id,
        checkoutAttemptId: checkoutGuard.attemptId,
        clientSecret: session.client_secret,
        client_secret: session.client_secret,
        expiresAt: session.expires_at,
        ...publicCheckout,
      });
    }

    return json({ id: session.id, checkoutAttemptId: checkoutGuard.attemptId, url: session.url, ...publicCheckout });
  };

  try {
    return await withCheckoutSessionPreparationLock(
      { userId, ipHash: hashCheckoutIp(checkoutClientIp) },
      prepareCheckoutSession,
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Stripe error creating checkout session';
    if (checkoutAttemptId) {
      await markCheckoutAttemptSessionFailed(checkoutAttemptId, message).catch((markError) => {
        console.warn('[checkout-guard] failed to mark checkout session failed', markError);
      });
    }
    console.error('POST /api/wallet error:', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
