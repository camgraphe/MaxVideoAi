import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';
import type Stripe from 'stripe';
import { missingDisposablePostgresCommand, startDisposablePostgres } from './helpers/disposable-postgres';

const userId = '00000000-0000-4000-8000-000000000264';
const frSigningSecret = 'whsec_cutover_fixture_fr';
const esSigningSecret = 'whsec_cutover_fixture_es';
const requireFrontend = createRequire(resolve('frontend/package.json'));

type Merchant = 'fr' | 'es';
type SessionFixture = Stripe.Checkout.Session & { owner: Merchant };
type StripeFixture = {
  esCountry: 'ES' | 'FR';
  esUnavailable?: boolean;
  esSignatureMissing?: boolean;
  sessions: Map<string, SessionFixture>;
  creations: Array<{ owner: Merchant; params: Stripe.Checkout.SessionCreateParams; idempotencyKey: string }>;
  customers: Merchant[];
  reads: Array<{ owner: Merchant; id: string }>;
  expirations: Array<{ owner: Merchant; id: string }>;
};

const fakeStripe = `
  import Stripe from '${requireFrontend.resolve('stripe')}';
  const fixture = () => globalThis.__stripeCutoverFixture;
  export default class FixtureStripe {
    constructor(key) {
      this.owner = key.endsWith('_es') ? 'es' : 'fr';
      this.webhooks = new Stripe(key).webhooks;
    }
    accounts = { retrieve: async () => {
      if (fixture().esUnavailable) throw new Error('Stripe unavailable in local simulation');
      return { id: 'acct_fixturees', country: fixture().esCountry };
    } };
    customers = {
      create: async () => { fixture().customers.push(this.owner); return { id: 'cus_' + this.owner }; },
      retrieve: async (id) => {
        if (id !== 'cus_' + this.owner) throw new Error('Stripe Customer belongs to another account');
        return { id };
      },
    };
    findSession(id) {
      const session = fixture().sessions.get(id);
      if (session?.owner !== this.owner) throw new Error('Stripe Session belongs to another account');
      return session;
    }
    checkout = { sessions: {
      create: async (params, { idempotencyKey }) => {
        const { creations, sessions } = fixture();
        creations.push({ owner: this.owner, params, idempotencyKey });
        const id = 'cs_test_' + this.owner + creations.length;
        const session = { id, owner: this.owner, object: 'checkout.session', livemode: false,
          status: 'open', payment_status: 'unpaid', payment_intent: null,
          currency: params.line_items[0].price_data.currency, amount_total: params.line_items[0].price_data.unit_amount,
          billing_address_collection: params.billing_address_collection,
          expires_at: params.expires_at, metadata: params.metadata,
          client_secret: id + '_secret_fixture', url: 'https://checkout.stripe.example/' + id };
        sessions.set(id, session);
        return session;
      },
      retrieve: async (id) => {
        fixture().reads.push({ owner: this.owner, id });
        return this.findSession(id);
      },
      expire: async (id) => {
        const session = this.findSession(id);
        fixture().expirations.push({ owner: this.owner, id });
        session.status = 'expired';
        return session;
      },
    } };
  }
`;

test('wallet cutover routes normal checkout requests and retains the original payment owner', { timeout: 60_000 }, async t => {
  const missing = missingDisposablePostgresCommand();
  if (missing) return t.skip(`${missing} is unavailable`);
  const pg = await startDisposablePostgres('wallet-sales-cutover');
  const folder = mkdtempSync(join(tmpdir(), 'wallet-stripe-cutover-'));
  const settings = { DATABASE_URL: pg.databaseUrl, CHECKOUT_CAPTCHA_MODE: 'progressive' };
  const oldSettings = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]));
  Object.assign(process.env, settings);
  const fixture: StripeFixture = {
    esCountry: 'FR', sessions: new Map(), creations: [], customers: [], reads: [], expirations: [],
  };
  const globals = globalThis as typeof globalThis & { __stripeCutoverFixture?: StripeFixture };
  globals.__stripeCutoverFixture = fixture;
  let closePools: (() => Promise<void>) | undefined;
  t.after(async () => {
    await closePools?.();
    for (const [key, value] of Object.entries(oldSettings)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    delete globals.__stripeCutoverFixture;
    rmSync(folder, { recursive: true, force: true });
    await pg.cleanup();
  });

  await pg.pool.query('CREATE TABLE profiles (id uuid PRIMARY KEY, preferred_currency text)');
  await pg.pool.query('INSERT INTO profiles (id, preferred_currency) VALUES ($1, $2)', [userId, 'usd']);
  const migration = readFileSync('neon/migrations/118_stripe_wallet_sales_control.sql', 'utf8');
  await pg.pool.query(migration);
  assert.deepEqual((await pg.pool.query('SELECT * FROM stripe_wallet_sales_control')).rows, [
    { singleton: true, cutover_at: null, es_approved: false, paused: false },
  ]);

  const output = join(folder, 'routes.cjs');
  await build({
    stdin: { resolveDir: process.cwd(), loader: 'ts', contents: `
      export { POST as wallet, GET as walletBalance } from './frontend/app/api/wallet/route';
      export { POST as french } from './frontend/app/api/stripe/webhook/route';
      export { POST as spanish } from './frontend/app/api/stripe/webhook/es/route';
      export { canStartCheckoutAfterMerchantChange, previousCheckoutStripe } from './frontend/server/stripe-wallet-transition';
      export { getStripeEventPool } from './frontend/app/api/stripe/webhook/_lib/stripe-webhook-event-state';
      export { expireAdminCheckoutSession } from './frontend/server/admin-checkout-sessions';
      export { getDb } from '@/lib/db';
    ` },
    outfile: output, bundle: true, platform: 'node', format: 'cjs',
    packages: 'external', tsconfig: 'frontend/tsconfig.json',
    plugins: [{ name: 'local-stripe-cutover', setup(builder) {
      const actualEnv = resolve('frontend/src/lib/env.ts');
      const mocks: Record<string, string> = {
        stripe: fakeStripe,
        'server-only': '',
        '@/lib/env': `
          import { ENV as original } from ${JSON.stringify(actualEnv)};
          export * from ${JSON.stringify(actualEnv)};
          export const ENV = { ...original, STRIPE_WALLET_SALES_CONTROL_ENABLED: 'true',
            STRIPE_SECRET_KEY: 'sk_test_cutover_fixture_fr', STRIPE_WEBHOOK_SECRET: '${frSigningSecret}',
            STRIPE_FR_ACCOUNT_ID: 'acct_fixturefr',
            STRIPE_ES_SECRET_KEY: 'sk_test_cutover_fixture_es',
            get STRIPE_ES_WEBHOOK_SECRET() { return globalThis.__stripeCutoverFixture.esSignatureMissing ? undefined : '${esSigningSecret}'; },
            STRIPE_ES_ACCOUNT_ID: 'acct_fixturees', STRIPE_ES_PUBLISHABLE_KEY: 'pk_test_cutover_es' };
        `,
        '@/lib/supabase-ssr': `export async function getRouteAuthContext() { return { userId: '${userId}' }; }`,
        '@/lib/exchange': `export async function convertCents(cents) { return { cents, rate: 1, source: 'fixture' }; }`,
        '@/server/supabase-admin': `export async function getUserIdentity() { return { email: null, fullName: null }; }`,
        '@/server/admin-audit': `export async function logAdminAction() {}`,
        '@/server/openai-conversions-context': `
          export async function readOpenAIRequestAttribution() { return null; }
          export function openAICheckoutMetadata() { return {}; }
        `,
      };
      builder.onResolve({ filter: /.*/ }, ({ path }) => {
        if (Object.hasOwn(mocks, path)) return { path, namespace: 'fixture' };
        if (path === requireFrontend.resolve('stripe')) return { path, external: true };
        if (/^(next\/server|next\/headers|pg)$/.test(path)) {
          return { path: requireFrontend.resolve(path), external: true };
        }
        return undefined;
      });
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({
        contents: mocks[args.path], loader: 'ts', resolveDir: process.cwd(),
      }));
    } }],
  });

  const routes = requireFrontend(output) as {
    wallet(request: Request): Promise<Response>;
    walletBalance(request: Request): Promise<Response>;
    french(request: Request): Promise<Response>;
    spanish(request: Request): Promise<Response>;
    canStartCheckoutAfterMerchantChange: typeof import('../frontend/server/stripe-wallet-transition').canStartCheckoutAfterMerchantChange;
    previousCheckoutStripe: typeof import('../frontend/server/stripe-wallet-transition').previousCheckoutStripe;
    expireAdminCheckoutSession(input: { adminUserId: string; attemptId: number }): Promise<{ status: string }>;
    getDb(): { end(): Promise<void> };
    getStripeEventPool(): { end(): Promise<void> };
  };
  closePools = async () => { await Promise.all([routes.getDb().end(), routes.getStripeEventPool().end()]); };
  const { NextRequest } = requireFrontend('next/server');
  const StripeSigner = requireFrontend('stripe') as typeof Stripe;
  const signer = new StripeSigner('sk_test_signing_only');
  const wallet = (mode = 'hosted', amountCents = 1000, currency = 'usd', locale = 'fr') => routes.wallet(new NextRequest('http://127.0.0.1/api/wallet', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode, amountCents, currency, locale }),
  }));
  const webhook = (owner: Merchant, type: string, id: string, session: SessionFixture) => {
    const payload = JSON.stringify({ object: 'event', type, id, livemode: false, data: { object: session } });
    const secret = owner === 'fr' ? frSigningSecret : esSigningSecret;
    return (owner === 'fr' ? routes.french : routes.spanish)(new Request('http://127.0.0.1/api/stripe/webhook', {
      method: 'POST', body: payload,
      headers: { 'Stripe-Signature': signer.webhooks.generateTestHeaderString({ payload, secret }) },
    }));
  };

  const frenchResponse = await wallet();
  assert.equal(frenchResponse.status, 200);
  const fr = await frenchResponse.json();
  assert.match(fr.id, /^cs_test_fr/);
  assert.equal(fr.publishableKey, undefined);
  const french = fixture.sessions.get(fr.id)!;
  await pg.pool.query(
    `INSERT INTO app_receipts (user_id, type, amount_cents, currency, description, stripe_checkout_session_id)
     VALUES ($1, 'topup', 500, 'USD', 'Historical credit', 'cs_test_historical_fr')`,
    [userId],
  );
  assert.equal((await (await routes.walletBalance(new NextRequest('http://127.0.0.1/api/wallet'))).json()).balance, 5);
  await pg.pool.query("UPDATE stripe_wallet_sales_control SET cutover_at = now() + interval '10 minutes'");
  assert.equal((await wallet()).status, 503);
  await pg.pool.query("UPDATE stripe_wallet_sales_control SET cutover_at = now() - interval '1 minute'");
  assert.equal((await wallet()).status, 503, 'midnight does not imply approval');
  await pg.pool.query('UPDATE stripe_wallet_sales_control SET es_approved = true');
  assert.equal((await wallet()).status, 503, 'a mismatched Stripe account must not send a sale to FR or ES');
  assert.equal(fixture.creations.length, 1);
  fixture.esCountry = 'ES';
  await t.test('missing ES signature or unavailable account pauses both modes without a French fallback', async () => {
    for (const prop of ['esSignatureMissing', 'esUnavailable'] as const) {
      fixture[prop] = true;
      try {
        for (const mode of ['hosted', 'express_checkout']) {
          const result = await wallet(mode);
          assert.equal(result.status, 503);
          assert.equal((await result.json()).code, 'checkout_paused');
        }
      } finally {
        delete fixture[prop];
      }
    }
    assert.equal(fixture.creations.length, 1);
    assert.deepEqual(fixture.customers, ['fr']);
  });

  french.status = 'complete';
  french.payment_intent = { id: 'pi_fr_late', status: 'processing' } as Stripe.PaymentIntent;
  const pending = await wallet('express_checkout');
  assert.equal(pending.status, 409);
  assert.equal((await pending.json()).code, 'checkout_payment_pending');
  await assert.rejects(routes.expireAdminCheckoutSession({ adminUserId: userId, attemptId: fr.checkoutAttemptId }), /already in progress/);

  const spanishResponse = await wallet('express_checkout', 2500);
  assert.equal(spanishResponse.status, 200);
  const es = await spanishResponse.json();
  assert.match(es.id, /^cs_test_es/);
  assert.equal(es.publishableKey, 'pk_test_cutover_es');
  assert.equal(es.clientSecret, es.id + '_secret_fixture');
  const reused = await (await wallet('express_checkout', 2500)).json();
  assert.deepEqual([reused.id, reused.publishableKey, reused.reused], [es.id, 'pk_test_cutover_es', true]);
  assert.deepEqual(fixture.customers, ['fr', 'es']);
  for (const [index, call] of fixture.creations.entries()) {
    assert.equal(call.params.customer, 'cus_' + call.owner);
    assert.equal(call.params.billing_address_collection, call.owner === 'es' ? 'required' : 'auto');
    assert.deepEqual(call.params.automatic_tax, { enabled: true });
    assert.equal(call.params.invoice_creation?.enabled, true);
    assert.equal(call.params.payment_intent_data?.metadata?.stripe_merchant, call.owner);
    assert.equal(call.idempotencyKey, 'wallet-checkout-attempt:' + [fr.checkoutAttemptId, es.checkoutAttemptId][index]);
  }
  assert.equal((await pg.pool.query('SELECT stripe_customer_id FROM profiles WHERE id = $1', [userId])).rows[0].stripe_customer_id, 'cus_fr');
  assert.deepEqual((await pg.pool.query('SELECT stripe_account_id, livemode, stripe_customer_id FROM stripe_checkout_customers')).rows,
    [{ stripe_account_id: 'acct_fixturees', livemode: false, stripe_customer_id: 'cus_es' }]);

  const spanish = fixture.sessions.get(es.id)!;
  spanish.status = 'complete';
  spanish.payment_status = 'paid';
  spanish.payment_intent = 'pi_es_earlier';
  const spanishSuccess = await webhook('es', 'checkout.session.completed', 'evt_es_paid', spanish);
  assert.equal(spanishSuccess.status, 200);
  french.payment_status = 'paid';
  french.payment_intent = 'pi_fr_late';
  assert.equal((await wallet()).status, 409, 'a paid session still waits for the recorded wallet credit');
  const late = await webhook('fr', 'checkout.session.async_payment_succeeded', 'evt_fr_late', french);
  assert.equal(late.status, 200);
  assert.deepEqual(await (await webhook('fr', 'checkout.session.async_payment_succeeded', 'evt_fr_late', french)).json(),
    { received: true, duplicate: true });
  const newSpanishHosted = await wallet('hosted', 1000, 'eur', 'es');
  assert.equal(newSpanishHosted.status, 200);
  const hosted = await newSpanishHosted.json();
  await t.test('ES Checkout in EUR and Express in USD retain tax, invoice and wallet units', () => {
    const [expressCall, hostedCall] = fixture.creations.slice(1);
    for (const [call, currency, locale, cents] of [
      [expressCall, 'usd', 'fr', 2500], [hostedCall, 'eur', 'es', 1000],
    ] as const) {
      const { params } = call;
      assert.equal(call.owner, 'es');
      assert.equal(params.locale, locale);
      assert.equal(params.billing_address_collection, 'required');
      assert.equal(params.line_items?.[0].price_data?.product_data?.name, locale === 'fr'
        ? 'Recharge portefeuille · 25,00 USD de crédits'
        : 'Recarga de billetera · 10,00 USD en créditos');
      assert.equal(params.line_items?.[0].price_data?.currency, currency);
      assert.equal(params.line_items?.[0].price_data?.product_data?.tax_code, 'txcd_10103001');
      assert.equal(params.line_items?.[0].price_data?.tax_behavior, 'exclusive');
      assert.equal(params.automatic_tax?.enabled, true);
      assert.equal(params.tax_id_collection?.enabled, true);
      assert.equal(params.invoice_creation?.enabled, true);
      assert.equal(params.metadata?.wallet_currency, 'USD');
      assert.equal(params.metadata?.wallet_amount_cents, String(cents));
      assert.equal(params.payment_intent_data?.metadata?.wallet_amount_cents, String(cents));
    }
  });
  assert.match(hosted.url, /^https:\/\/checkout\.stripe\.example\/cs_test_es/);
  assert.equal((await routes.expireAdminCheckoutSession({ adminUserId: userId, attemptId: hosted.checkoutAttemptId })).status, 'expired');
  assert.deepEqual(fixture.expirations, [{ owner: 'es', id: hosted.id }]);
  assert.ok(fixture.reads.every(({ id, owner }) => id.startsWith('cs_test_' + owner)));

  await pg.pool.query('UPDATE stripe_wallet_sales_control SET paused = true');
  await pg.pool.query(migration);
  assert.deepEqual((await pg.pool.query('SELECT paused, es_approved FROM stripe_wallet_sales_control')).rows,
    [{ paused: true, es_approved: true }], 'a repeated migration must preserve the existing pause');
  assert.equal((await wallet()).status, 503);
  assert.equal(fixture.creations.length, 3);
  assert.deepEqual((await pg.pool.query(`SELECT metadata->>'stripe_merchant' AS merchant, amount_cents, stripe_checkout_session_id
      FROM app_receipts ORDER BY id`)).rows, [
    { merchant: null, amount_cents: 500, stripe_checkout_session_id: 'cs_test_historical_fr' },
    { merchant: 'es', amount_cents: 2500, stripe_checkout_session_id: es.id },
    { merchant: 'fr', amount_cents: 1000, stripe_checkout_session_id: fr.id },
  ]);
  assert.equal((await (await routes.walletBalance(new NextRequest('http://127.0.0.1/api/wallet'))).json()).balance, 40);

  await t.test('loss of the control row blocks sales, then explicit ES recovery keeps the original balance', async () => {
    await pg.pool.query('DELETE FROM stripe_wallet_sales_control');
    assert.equal((await wallet()).status, 503);
    assert.equal(fixture.creations.length, 3);
    await pg.pool.query("INSERT INTO stripe_wallet_sales_control (cutover_at, es_approved) VALUES (now() - interval '1 minute', true)");
    const resumed = await wallet('hosted', 3000, 'usd', 'en');
    assert.equal(resumed.status, 200);
    assert.match((await resumed.json()).id, /^cs_test_es/);
    assert.equal(fixture.creations.at(-1)?.params.locale, 'en');
    assert.equal((await (await routes.walletBalance(new NextRequest('http://127.0.0.1/api/wallet'))).json()).balance, 40);
  });

  await t.test('intent-only credits can progress past one batch without hiding an older unpaid checkout', async () => {
    const canSwitch = () => routes.canStartCheckoutAfterMerchantChange({
      stripe: routes.previousCheckoutStripe('es'), merchant: 'es', userId, amountCents: 5000, livemode: false,
    });
    const oldPending = 'cs_test_fr_history_0';
    for (let i = 0; i < 13; i++) {
      const id = 'cs_test_fr_history_' + i;
      const intent = 'pi_history_' + i;
      fixture.sessions.set(id, { ...french, id, status: i ? 'complete' : 'open',
        payment_status: i ? 'paid' : 'unpaid', payment_intent: i ? intent : null });
      await pg.pool.query(
        `INSERT INTO checkout_attempts (user_id, ip_hash, amount_cents, mode, outcome, stripe_checkout_session_id)
         VALUES ($1, 'fixture', 5000, 'hosted', 'session_created', $2)`, [userId, id],
      );
      if (i) await pg.pool.query(
        `INSERT INTO app_receipts (user_id, type, amount_cents, stripe_payment_intent_id)
         VALUES ($1, 'topup', 5000, $2)`, [userId, intent],
      );
    }
    fixture.reads.length = 0;
    assert.equal(await canSwitch(), false, 'the first bounded review leaves the older session unchecked');
    assert.equal(fixture.reads.length, 12);
    fixture.reads.length = 0;
    assert.equal(await canSwitch(), false, 'the remaining checkout is still payable');
    assert.deepEqual(fixture.reads, [{ owner: 'fr', id: oldPending }]);
    fixture.sessions.get(oldPending)!.status = 'expired';
    assert.equal(await canSwitch(), true);
    assert.equal((await pg.pool.query('SELECT count(*)::int AS n FROM app_receipts')).rows[0].n, 15);
    for (const metadata of [
      { stripe_merchant: 'es' }, { stripe_livemode: true }, { sessionId: 'cs_test_fr_unrelated' },
    ]) {
      await pg.pool.query(
        "UPDATE app_receipts SET metadata = $1 WHERE stripe_payment_intent_id = 'pi_history_1'", [metadata],
      );
      assert.equal(await canSwitch(), false, 'a cached mapping still requires a matching receipt');
    }
  });
});
