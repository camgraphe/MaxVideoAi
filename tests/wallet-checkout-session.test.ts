import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  buildWalletTopUpCheckoutSessionParams,
  normalizeWalletTopUpAmountCents,
} from '../frontend/src/lib/stripe-checkout.ts';

function buildParams(overrides: Partial<Parameters<typeof buildWalletTopUpCheckoutSessionParams>[0]> = {}) {
  return buildWalletTopUpCheckoutSessionParams({
    currency: 'eur',
    settlementAmountCents: 1200,
    successUrl: 'https://maxvideoai.com/billing?status=success',
    cancelUrl: 'https://maxvideoai.com/billing?status=cancelled',
    sessionMetadata: { kind: 'topup', wallet_amount_cents: '1000' },
    paymentIntentMetadata: { kind: 'topup', wallet_amount_cents: '1000' },
    productTaxCode: 'txcd_10103001',
    ...overrides,
  });
}

test('wallet top-up Checkout uses Stripe dynamic payment methods for wallets', () => {
  const before = Math.floor(Date.now() / 1000);
  const params = buildParams();
  const after = Math.floor(Date.now() / 1000);

  assert.equal(params.mode, 'payment');
  assert.equal(params.payment_method_types, undefined);
  assert.equal(typeof params.expires_at, 'number');
  assert.ok(params.expires_at >= before + 30 * 60);
  assert.ok(params.expires_at <= after + 31 * 60);
  assert.equal(params.success_url, 'https://maxvideoai.com/billing?status=success');
  assert.equal(params.cancel_url, 'https://maxvideoai.com/billing?status=cancelled');
  assert.equal(params.ui_mode, undefined);
  assert.equal(params.return_url, undefined);
  assert.equal(params.billing_address_collection, 'auto');
  assert.equal(params.shipping_address_collection, undefined);
  assert.deepEqual(params.automatic_tax, { enabled: true });
  assert.equal(params.invoice_creation?.enabled, true);
  assert.equal(params.invoice_creation?.invoice_data?.metadata?.kind, 'topup');
});

test('wallet top-up Checkout keeps PaymentIntent metadata', () => {
  const params = buildParams({
    paymentIntentMetadata: { kind: 'topup', wallet_amount_cents: '2500', settlement_currency: 'EUR' },
  });

  assert.deepEqual(params.payment_intent_data?.metadata, {
    kind: 'topup',
    wallet_amount_cents: '2500',
    settlement_currency: 'EUR',
  });
});

test('wallet top-up amount normalization rejects malformed amounts before Stripe', () => {
  assert.equal(normalizeWalletTopUpAmountCents(undefined), 1000);
  assert.equal(normalizeWalletTopUpAmountCents(2500.4), 2500);
  assert.equal(normalizeWalletTopUpAmountCents(500), 1000);
  assert.equal(normalizeWalletTopUpAmountCents('not-a-number'), null);
  assert.equal(normalizeWalletTopUpAmountCents(Number.NaN), null);
});

test('wallet top-up Checkout can attach a Stripe Customer and update supported billing fields', () => {
  const params = buildParams({
    customer: 'cus_123',
    customerUpdate: {
      address: 'auto',
      name: 'auto',
    },
  });

  assert.equal(params.customer, 'cus_123');
  assert.deepEqual(params.customer_update, {
    address: 'auto',
    name: 'auto',
  });
  assert.equal(params.invoice_creation?.enabled, true);
  assert.equal(params.invoice_creation?.invoice_data?.metadata?.kind, 'topup');
});

test('wallet top-up Checkout omits customer update without a Stripe Customer', () => {
  const params = buildParams({
    customerUpdate: {
      address: 'auto',
      name: 'auto',
    },
  });

  assert.equal(params.customer, undefined);
  assert.equal(params.customer_update, undefined);
  assert.equal(params.invoice_creation?.enabled, true);
  assert.equal(params.invoice_creation?.invoice_data?.metadata?.kind, 'topup');
});

test('wallet top-up Checkout can create Elements sessions for Express Checkout', () => {
  const params = buildParams({
    checkoutUiMode: 'elements',
    successUrl: undefined,
    cancelUrl: undefined,
    returnUrl: 'https://maxvideoai.com/billing?status=success',
  });

  assert.equal(params.ui_mode, 'elements');
  assert.equal(params.return_url, 'https://maxvideoai.com/billing?status=success');
  assert.equal(params.success_url, undefined);
  assert.equal(params.cancel_url, undefined);
  assert.equal(params.payment_method_types, undefined);
  assert.deepEqual(params.automatic_tax, { enabled: true });
  assert.equal(params.invoice_creation?.enabled, true);
  assert.equal(params.invoice_creation?.invoice_data?.metadata?.kind, 'topup');
});

test('native wallets collect the address required by Google Pay with Stripe Tax', () => {
  const params = buildParams({
    checkoutUiMode: 'elements',
    returnUrl: 'https://maxvideoai.com/billing?status=success',
    customer: 'cus_123',
    customerUpdate: { address: 'auto', name: 'auto' },
  });
  const countries = params.shipping_address_collection?.allowed_countries ?? [];
  for (const country of ['US', 'ES', 'FR', 'GB', 'DE', 'BR', 'JP', 'AU', 'IN'] as const) {
    assert.ok(countries.includes(country), `${country} must remain eligible for native wallet payments`);
  }
  assert.deepEqual(params.customer_update, { address: 'auto', name: 'auto', shipping: 'auto' });
  assert.equal(params.metadata?.wallet_express_tax_address, '1');
  assert.deepEqual(params.automatic_tax, { enabled: true });
  assert.equal(params.shipping_options, undefined, 'digital credits must not add a shipping charge');
});

test('native address collection does not send customer_update without a customer', () => {
  const params = buildParams({
    checkoutUiMode: 'elements',
    returnUrl: 'https://maxvideoai.com/billing?status=success',
  });
  assert.ok(params.shipping_address_collection);
  assert.equal(params.customer_update, undefined);
});

test('temporary Amex restriction covers first and returning hosted top-ups while preserving native wallets', () => {
  for (const checkoutUiMode of ['hosted', 'elements'] as const) {
    for (const firstTopUp of [true, false]) {
      const params = buildParams({
        blockAmexCards: true,
        checkoutUiMode,
        returnUrl: 'https://maxvideoai.com/billing?status=success',
        sessionMetadata: { kind: 'topup', first_wallet_topup: String(firstTopUp) },
      });
      if (checkoutUiMode === 'hosted') {
        assert.deepEqual(params.payment_method_options, {
          card: { restrictions: { brands_blocked: ['american_express'] } },
        });
      } else {
        assert.equal(params.payment_method_options, undefined);
      }
      assert.equal(params.payment_method_types, undefined);
      assert.equal(params.metadata?.first_wallet_topup, String(firstTopUp));
    }
  }
});

test('wallet top-up applies the hosted Amex filter while retaining shared fraud controls', () => {
  const routeSource = fs.readFileSync(path.join(process.cwd(), 'frontend/app/api/wallet/route.ts'), 'utf8');
  const checkoutSource = fs.readFileSync(path.join(process.cwd(), 'frontend/src/lib/stripe-checkout.ts'), 'utf8');

  assert.match(routeSource, /async function hasCompletedWalletTopUp\(userId: string\)/);
  assert.match(routeSource, /first_wallet_topup: String\(isFirstTopUp\)/);
  assert.match(routeSource, /STRIPE_HOSTED_CHECKOUT_API_VERSION = '2025-02-24.acacia'/);
  assert.match(routeSource, /await evaluateWalletCheckoutGuard\(/);
  assert.match(routeSource, /checkoutGuard.action === 'captcha_required'/);
  assert.match(routeSource, /checkoutGuard.action === 'rate_limited'/);
  assert.match(routeSource, /checkout_captcha_passed: String\(checkoutGuard.captchaPassed\)/);
  assert.match(routeSource, /blockAmexCards: HOSTED_CHECKOUT_BLOCK_AMEX/);
  assert.match(routeSource, /amexBlocked: HOSTED_CHECKOUT_BLOCK_AMEX && !isExpressCheckoutTopUp/);
  assert.match(checkoutSource, /blockAmexCards && checkoutUiMode !== 'elements'/);
  assert.doesNotMatch(routeSource, /express_checkout_unavailable_for_first_topup/);
});

test('wallet route honors bearer auth tokens sent by billing clients', () => {
  const routeSource = fs.readFileSync(path.join(process.cwd(), 'frontend/app/api/wallet/route.ts'), 'utf8');

  assert.match(routeSource, /getRouteAuthContext/);
  assert.match(routeSource, /async function resolveAuthenticatedUser\(req: NextRequest\)/);
  assert.match(routeSource, /getRouteAuthContext\(req\)/);
  assert.match(routeSource, /const userId = await resolveAuthenticatedUser\(req\);/);
});

test('wallet route validates and propagates consented journey attribution', () => {
  const routeSource = fs.readFileSync(path.join(process.cwd(), 'frontend/app/api/wallet/route.ts'), 'utf8');

  assert.match(routeSource, /normalizeWalletAttribution\(body\.analyticsJourney, analyticsConsentGranted\)/);
  assert.match(routeSource, /buildWalletAttributionMetadata/);
  assert.match(routeSource, /buildCheckoutAttemptAttributionMetadata/);
  assert.match(routeSource, /attribution: walletAttribution/);
  assert.match(routeSource, /resolveWalletGa4CheckoutContext/);
  assert.match(routeSource, /Object\.assign\(sessionMetadata, walletGa4Context\.metadata\)/);
  assert.equal((routeSource.match(/hasAnalyticsConsent\(req\)/g) ?? []).length, 1);
});

test('wallet GET delegates aggregated receipt reads instead of returning the ledger', () => {
  const routeSource = fs.readFileSync(path.join(process.cwd(), 'frontend/app/api/wallet/route.ts'), 'utf8');
  const summarySource = fs.readFileSync(path.join(process.cwd(), 'frontend/src/server/wallet-summary.ts'), 'utf8');

  assert.match(routeSource, /getWalletSummary/);
  assert.match(summarySource, /SUM\(CASE WHEN type = 'topup'/);
  assert.match(summarySource, /SUM\(CASE WHEN type = 'charge'/);
  assert.match(summarySource, /SUM\(CASE WHEN type = 'refund'/);
  assert.match(summarySource, /STRING_AGG\(DISTINCT LOWER\(currency\)/);
  assert.doesNotMatch(summarySource, /SELECT type, amount_cents, currency FROM app_receipts WHERE user_id = \$1/);
});

test('wallet checkout preserves the FX margin and timestamp in payment metadata', () => {
  const params = buildWalletTopUpCheckoutSessionParams({
    currency: 'eur', settlementAmountCents: 894,
    successUrl: 'https://maxvideoai.com/billing', cancelUrl: 'https://maxvideoai.com/billing',
    productTaxCode: 'txcd_test', sessionMetadata: { kind: 'topup', user_id: 'user_1' },
    paymentIntentMetadata: { kind: 'topup', user_id: 'user_1' },
    fxQuote: { rate: 0.8726, source: 'frankfurter', marginBps: 250, rateTimestamp: '2026-09-19T00:00:00Z' },
  });
  assert.equal(params.metadata?.fx_margin_bps, '250');
  assert.equal(params.metadata?.rate_timestamp, '2026-09-19T00:00:00Z');
  assert.equal(params.payment_intent_data?.metadata?.fx_margin_bps, '250');
  assert.equal(params.payment_intent_data?.metadata?.fx_rate, '0.8726');
  assert.equal(params.invoice_creation?.invoice_data?.metadata?.kind, 'topup');
});


test('hosted checkout lets returning wallet customers correct the saved tax address', () => {
  const params = buildParams({
    customer: 'cus_returning_wallet',
    customerHasShippingAddress: true,
    customerUpdate: { address: 'auto', name: 'auto' },
    blockAmexCards: true,
  });
  assert.ok(params.shipping_address_collection?.allowed_countries.includes('FR'));
  assert.deepEqual(params.customer_update, { address: 'auto', name: 'auto', shipping: 'auto' });
  assert.equal(params.ui_mode, undefined);
  assert.deepEqual(params.payment_method_options, { card: { restrictions: { brands_blocked: ['american_express'] } } });
  assert.deepEqual(params.automatic_tax, { enabled: true });
});

test('ES top-ups show wallet USD separately from the price and collect a billing address', () => {
  const cases = [
    ['en', 'Wallet top-up', 'Wallet top-up · 50.00 USD in credits'],
    ['fr', 'Recharge portefeuille', 'Recharge portefeuille · 50,00 USD de crédits'],
    ['es', 'Recarga de billetera', 'Recarga de billetera · 50,00 USD en créditos'],
  ] as const;
  for (const [locale, productName, expected] of cases) {
    for (const checkoutUiMode of ['hosted', 'elements'] as const) {
      for (const currency of ['eur', 'usd']) {
        const sessionMetadata = {
          kind: 'topup', stripe_merchant: 'es', wallet_currency: 'USD', wallet_amount_cents: '5000',
        };
        const params = buildParams({
          checkoutUiMode, currency, locale, productName, sessionMetadata,
          settlementAmountCents: currency === 'eur' ? 4650 : 5000,
          paymentIntentMetadata: { ...sessionMetadata },
          returnUrl: 'https://maxvideoai.com/billing',
          customer: 'cus_test_sandbox',
          customerUpdate: { address: 'auto', name: 'auto' },
        });
        const price = params.line_items?.[0]?.price_data;
        assert.equal(params.billing_address_collection, 'required');
        assert.equal(price?.product_data?.name, expected);
        assert.equal(price?.unit_amount, currency === 'eur' ? 4650 : 5000);
        assert.equal(price?.currency, currency);
        assert.equal(price?.tax_behavior, 'exclusive');
        assert.equal(price?.product_data?.tax_code, 'txcd_10103001');
        assert.equal(params.metadata?.wallet_amount_cents, '5000');
        assert.equal(params.payment_intent_data?.metadata?.wallet_amount_cents, '5000');
        assert.equal(params.automatic_tax?.enabled, true);
        assert.equal(params.tax_id_collection?.enabled, true);
        assert.equal(params.invoice_creation?.enabled, true);
        assert.equal(!!params.shipping_address_collection, checkoutUiMode === 'elements');
        assert.equal(params.customer_update?.address, 'auto');
      }
    }
  }
});

test('FR and legacy top-ups keep the existing billing fields and label', () => {
  for (const merchant of ['fr', undefined]) {
    const params = buildParams({
      sessionMetadata: { kind: 'topup', wallet_amount_cents: '5000', ...(merchant ? { stripe_merchant: merchant } : {}) },
    });
    assert.equal(params.billing_address_collection, 'auto');
    assert.equal(params.line_items?.[0]?.price_data?.product_data?.name, 'Wallet top-up');
  }
});

test('ES credit label keeps exact cents and rejects an invalid wallet unit', () => {
  const metadata = { kind: 'topup', stripe_merchant: 'es', wallet_currency: 'USD', wallet_amount_cents: '1234' };
  const make = (updates: Record<string, string>) => buildParams({ sessionMetadata: { ...metadata, ...updates } });
  assert.equal(make({}).line_items?.[0]?.price_data?.product_data?.name, 'Wallet top-up · 12.34 USD in credits');
  for (const value of ['0', '1e3', '1000.20', 'NaN', '-1000', '2147483648', '']) {
    assert.throws(() => make({ wallet_amount_cents: value }), /invalid ES wallet credit/);
  }
  assert.throws(() => make({ wallet_currency: 'EUR' }), /invalid ES wallet credit/);
});
