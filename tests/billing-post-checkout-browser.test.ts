import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { chromium, expect } from '@playwright/test';

// Exercise the real BillingClient and its hooks. No live network, credentials or payment.
test('a checkout return reads the receipt without starting the next payment', { timeout: 35_000 }, async t => {
  const fixtures: Record<string, string> = {
    '@/components/HeaderBar': 'export const HeaderBar = () => null',
    '@/components/AppSidebar': 'export const AppSidebar = () => null',
    '@/hooks/useRequireAuth': `export const useRequireAuth = () => {
      if (!window.account) {
        window.authPending = true;
        return { loading: true, session: null };
      }
      return { loading: false, session: { user: { id: window.account }, access_token: 'fixture' } };
    }`,
    '@/lib/i18n/I18nProvider': "export const useI18n = () => ({ locale: 'en', t: (_, fallback) => fallback })",
    'next/navigation': 'export const useSearchParams = () => new URLSearchParams(location.search)',
    'next/link': "export default 'a'",
    '@stripe/stripe-js': `export const loadStripe = async (key) => {
      window.stripeLoads++;
      if (window.failOnce) {
        window.failOnce = false;
        throw new Error('Temporary Stripe.js load error');
      }
      return {
        async redirectToCheckout({ sessionId }) {
          window.hostedRedirects.push({ key, sessionId });
          return { error: { message: 'Stay on the fixture for the next attempt' } };
        },
        initCheckout({ clientSecret }) {
          window.stripeSessions.push({ key, clientSecret });
          const events = {};
          return {
            loadActions: async () => ({ type: 'success', actions: {} }),
            createExpressCheckoutElement: () => ({
              on(key, fn) { events[key] = fn; },
              mount(el) { el.textContent = 'Wallet fixture'; events.ready({availablePaymentMethods: {link: true}}); },
              destroy() {},
            })
          };
        }
      };
    }`,
  };
  const bundle = await build({
    stdin: { contents: `
      import { createRoot } from 'react-dom/client';
      import { BillingClient } from './app/(core)/billing/_components/BillingClient';
      const root = createRoot(document.getElementById('root'));
      window.renderAccount = (id) => {
        window.account = id;
        root.render(<BillingClient initialBillingIntent={null} signedLoginRedirectTarget={null}/>);
      };
      window.stripeLoads = 0;
      window.stripeSessions = [];
      window.hostedRedirects = [];
      window.renderAccount(location.hash === '#await-auth' ? null : 'first');
    `, resolveDir: resolve('frontend'), loader: 'tsx' },
    bundle: true, write: false, platform: 'browser', format: 'iife', jsx: 'automatic',
    tsconfig: 'frontend/tsconfig.json', outfile: 'fixture.js', external: ['/assets/*'],
    define: { 'process.env': JSON.stringify({NODE_ENV:'production',NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY:'pk_test_fixture'}) },
    plugins: [{ name: 'billing-boundaries', setup(b) {
      b.onResolve({ filter: /.*/ }, ({ path }) => Object.hasOwn(fixtures, path) ? {path, namespace: 'stub'} : undefined);
      b.onLoad({filter: /.*/, namespace:'stub'}, ({ path }) => ({contents: fixtures[path]}));
    }}],
  });
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(4000);
  const preparations: { mode: string; amountCents: number }[] = [];
  const quotes: number[][] = [];
  const errors: string[] = [];
  let receipt = true;
  let spanish = false;
  let hosted: { id: string; url?: string; publishableKey?: string } | null = null;
  let hold: 'checkout_paused' | 'checkout_payment_pending' | null = null;
  let checks = 0;
  page.on('pageerror', err => { errors.push(err.message); console.error(err.message); });
  await page.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== 'https://billing.test') return route.abort();
    switch (url.pathname) {
      case '/assets/payments/stripe-wordmark.svg':
        return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' });
      case '/billing':
        return route.fulfill({ contentType: 'text/html', body: '<div id="root"></div><link rel="stylesheet" href="/fixture.css"><script src="/fixture.js"></script>' });
      case '/fixture.css':
        return route.fulfill({ contentType: 'text/css', body: bundle.outputFiles[1].text });
      case '/fixture.js':
        return route.fulfill({ contentType: 'text/javascript', body: bundle.outputFiles[0].text });
      case '/api/me/currency':
        return route.fulfill({ json: { ok: true, enabled: ['EUR','USD'], currency: 'USD' } });
      case '/api/stripe-mode':
        return route.fulfill({ json: { mode: 'test' } });
      case '/api/receipts': {
        const match = url.searchParams.get('checkoutSessionId') === 'cs_test_confirm';
        if (match) checks++;
        return route.fulfill({ json: { ok: true, receipts: match && receipt ?
          [{ type: 'topup', amount_cents: 2500, currency: 'USD', id: 1 }] : [] } });
      }
      case '/api/topup/quote': {
        const { amounts } = req.postDataJSON();
        quotes.push(amounts);
        return route.fulfill({ json: { ok: true, quotes: amounts.map((n: number) =>
          ({usdAmountCents:n,localAmountMinor:n,currency:'USD'})) } });
      }
      case '/api/wallet':
        if (req.method() === 'GET') return route.fulfill({ json: { balance: 42, currency: 'USD' } });
        preparations.push(req.postDataJSON());
        if (hold) return route.fulfill({
          status: hold === 'checkout_paused' ? 503 : 409, json: { error: hold, code: hold },
        });
        if (hosted && !req.postDataJSON().mode) return route.fulfill({ json: hosted });
        return route.fulfill({ json: {
          id: 'cs_test_prepared', checkoutAttemptId: 2, expiresAt: Date.now() / 1000 + 1800,
          ...(spanish ? { clientSecret: 'fixture_es', publishableKey: 'pk_test_fixture_es' } : { clientSecret: 'fixture' }),
        } });
      case '/api/checkout-events':
        return route.fulfill({ status: 204 });
      default:
        return route.abort();
    }
  });
  const returned = 'https://billing.test/billing?status=success&amount=25.00&amountCents=2500&currency=USD&settlementCurrency=EUR&checkoutSessionId=cs_test_confirm';
  await page.goto(returned + '#await-auth');
  await page.waitForFunction(() => (window as any).authPending);
  assert.equal(await page.evaluate(() => (window as any).stripeLoads), 0, 'a return must not initialize Stripe while waiting for auth');
  assert.equal(checks, 0);
  await page.evaluate(() => (window as any).renderAccount('first'));
  await expect(page.locator('[data-status="confirmed"]')).toContainText('$25.00 added');
  assert.equal(await page.getByText('Checking your top-up…').count(), 0, 'a stale checking toast must not contradict a confirmed receipt');
  await expect(page.locator('[data-wallet-balance]')).toHaveText('$42.00');
  // Wait beyond the 300 ms wallet debounce and the receipt follow-up.
  await page.waitForTimeout(2250);
  assert.equal(preparations.length, 0, 'returning must not POST a new Checkout Session');
  assert.equal(quotes.length, 0, 'checking the receipt needs no new quote');
  assert.equal(await page.evaluate(() => (window as any).stripeLoads), 0);
  assert.equal(checks, 1);
  await page.getByRole('button', {name:'New top-up'}).click();
  await expect(page.getByText('Wallet fixture')).toBeVisible();
  assert.equal(await page.evaluate(() => (window as any).stripeLoads), 1);
  assert.deepEqual(await page.evaluate(() => (window as any).stripeSessions), [
    { key: 'pk_test_fixture', clientSecret: 'fixture' },
  ]);
  assert.deepEqual(preparations.map(({mode,amountCents}) => [mode, amountCents]), [['express_checkout',2500]]);
  preparations.length = 0;
  receipt = false;
  await page.goto(returned);
  await expect(page.getByText('Verifying your payment…')).toBeVisible();
  await expect(page.getByRole('button', {name:'Check again'})).toBeVisible();
  await expect(page.locator('[data-status="confirmed"]')).toHaveCount(0);
  receipt = true;
  await page.getByRole('button', {name:'Check again'}).click();
  await expect(page.locator('[data-status="confirmed"]')).toBeVisible();
  assert.equal(preparations.length, 0, 'a receipt recheck never starts payment');
  spanish = true;
  await page.evaluate(() => (window as any).renderAccount('second'));
  await expect(page.locator('[data-status="confirmed"]')).toHaveCount(0);
  await expect(page.getByText('Wallet fixture')).toBeVisible();
  assert.equal(preparations.length, 1, 'another account must not inherit the previous return screen');
  assert.deepEqual(await page.evaluate(() => (window as any).stripeSessions.at(-1)), {
    key: 'pk_test_fixture_es', clientSecret: 'fixture_es',
  });
  await page.evaluate(() => (window as any).renderAccount('first'));
  await expect(page.getByText('Wallet fixture')).toBeVisible();
  await expect(page.getByRole('button', {name:'New top-up'})).toHaveCount(0);
  preparations.length = 0;
  await page.goto(returned.replace('status=success','status=cancelled'));
  await expect(page.getByText('Wallet fixture')).toBeVisible();
  assert.deepEqual(preparations.map(p=>p.amountCents), [2500], 'cancellation keeps the selected amount available');
  preparations.length = 0;
  quotes.length = 0;
  await page.goto('https://billing.test/billing?amount=999999999999900&currency=USD');
  await expect(page.locator('#billing-custom-amount-help')).toHaveAttribute('data-error', 'true');
  await expect(page.getByRole('button', {name:'Set amount'})).toBeDisabled();
  await expect(page.getByRole('button', {name:'Continue to Stripe'})).not.toBeVisible();
  await page.waitForTimeout(500);
  assert.equal(preparations.length, 0, 'an oversized URL never prepares a session or substitutes a preset');
  assert.equal(quotes.length, 0);
  await page.locator('#billing-custom-amount').fill('12.34');
  await page.getByRole('button', {name:'Set amount'}).click();
  await expect(page.getByText('Wallet fixture')).toBeVisible();
  assert.deepEqual(preparations.map(p=>p.amountCents), [1234]);
  await page.locator('#billing-custom-amount').fill('9999999999999');
  await page.locator('#billing-custom-amount').press('Enter');
  await expect(page.getByRole('button', {name:'Set amount'})).toBeDisabled();
  await expect(page.getByRole('button', {name:'Continue to Stripe'})).not.toBeVisible();
  assert.deepEqual(preparations.map(p=>p.amountCents), [1234]);
  await page.locator('#billing-custom-amount').fill('40');
  await page.locator('#billing-custom-amount').press('Enter');
  await expect.poll(() => preparations.map(p => p.amountCents)).toEqual([1234,4000]);

  await t.test('a deliberate retry rechecks the pause and the pending payment before mounting ES', async () => {
    preparations.length = 0;
    hold = 'checkout_paused';
    await page.goto('https://billing.test/billing');
    await expect(page.getByText(/Credit purchases are temporarily paused/)).toBeVisible();
    await expect(page.locator('[data-wallet-balance]')).toHaveText('$42.00');
    const retry = page.getByRole('button', { name: 'Try again', exact: true });
    hold = 'checkout_payment_pending';
    await retry.click();
    await expect(page.getByText(/A previous payment for this amount/)).toBeVisible();
    assert.deepEqual(await page.evaluate(() => (window as any).stripeSessions), []);
    hold = null;
    await retry.click();
    await expect(page.getByText('Wallet fixture')).toBeVisible();
    assert.deepEqual(preparations.map(p => p.mode), Array(3).fill('express_checkout'));
    assert.deepEqual(await page.evaluate(() => (window as any).stripeSessions), [
      { key: 'pk_test_fixture_es', clientSecret: 'fixture_es' },
    ]);
  });
  await t.test('hosted fallback follows each session key and a URL skips Stripe initialization', async () => {
    spanish = false;
    hold = null;
    await page.goto('https://billing.test/billing?fixture=hosted');
    await expect(page.getByText('Wallet fixture')).toBeVisible();
    const checkout = page.getByRole('button', { name: 'Continue to Stripe', exact: true });
    const redirects = () => page.evaluate(() => (window as any).hostedRedirects);
    hosted = { id: 'cs_test_es', publishableKey: 'pk_test_fixture_es' };
    await page.evaluate(() => { (window as any).failOnce = true; });
    await checkout.click();
    await expect.poll(() => page.evaluate(() => (window as any).failOnce)).toBe(false);
    assert.deepEqual(await redirects(), [], 'a failed load never redirects to the default merchant');
    await checkout.click();
    await expect.poll(redirects).toHaveLength(1);
    hosted = { id: 'cs_test_next', publishableKey: 'pk_test_fixture_next' };
    await checkout.click();
    await expect.poll(redirects).toHaveLength(2);
    hosted = { id: 'cs_test_fr' };
    await checkout.click();
    await expect.poll(redirects).toEqual([
      { key: 'pk_test_fixture_es', sessionId: 'cs_test_es' },
      { key: 'pk_test_fixture_next', sessionId: 'cs_test_next' },
      { key: 'pk_test_fixture', sessionId: 'cs_test_fr' },
    ]);
    const loads = await page.evaluate(() => (window as any).stripeLoads);
    hosted = { id: 'cs_test_url', url: '#hosted', publishableKey: 'pk_test_fixture_url' };
    await checkout.click();
    await expect(page).toHaveURL(/#hosted$/);
    assert.equal(await page.evaluate(() => (window as any).stripeLoads), loads);
    assert.equal((await redirects()).length, 3);
  });
  assert.deepEqual(errors, []);
});
