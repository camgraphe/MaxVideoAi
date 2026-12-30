import assert from 'node:assert/strict';
import test from 'node:test';
import Stripe from 'stripe';
import { startDisposablePostgres } from './helpers/disposable-postgres';

const userId = '00000000-0000-4000-8000-000000000250';
const frSigningSecret = 'whsec_local_fixture_fr';
const esSigningSecret = 'whsec_local_fixture_es';
const signer = new Stripe('sk_test_local_stripe_signer');

function signedRequest(path: string, type: string, id: string, object: unknown, secret: string, livemode = false) {
  const payload = JSON.stringify({ id, type, object: 'event', livemode, data: { object } });
  const signature = signer.webhooks.generateTestHeaderString({ payload, secret });
  return new Request('http://127.0.0.1' + path, {
    method: 'POST',
    headers: { 'Stripe-Signature': signature },
    body: payload,
  });
}

function topupMetadata(walletCents: number) {
  return { kind: 'topup', user_id: userId, wallet_amount_cents: String(walletCents), wallet_currency: 'USD' };
}

test('signed French and Spanish deliveries reconcile one wallet without mixing receipts', async t => {
  const postgres = await startDisposablePostgres('stripe-merchant-webhook');
  const settings = {
    DATABASE_URL: postgres.databaseUrl,
    STRIPE_SECRET_KEY: 'sk_test_local_fr',
    STRIPE_WEBHOOK_SECRET: frSigningSecret,
    STRIPE_ES_SECRET_KEY: 'sk_test_local_es',
    STRIPE_ES_WEBHOOK_SECRET: esSigningSecret,
  };
  const previous = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]));
  Object.assign(process.env, settings);
  let stopApplicationPools: (() => Promise<void>) | undefined;
  t.after(async () => {
    await stopApplicationPools?.();
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await postgres.cleanup();
  });

  await postgres.pool.query('CREATE TABLE profiles (id uuid PRIMARY KEY, preferred_currency text)');
  await postgres.pool.query('INSERT INTO profiles (id) VALUES ($1)', [userId]);
  const { getDb } = await import('../frontend/src/lib/db');
  const { getStripeEventPool } = await import('../frontend/app/api/stripe/webhook/_lib/stripe-webhook-event-state');
  stopApplicationPools = async () => {
    await Promise.all([getDb().end(), getStripeEventPool().end()]);
  };

  const french = await import('../frontend/app/api/stripe/webhook/route');
  const spanish = await import('../frontend/app/api/stripe/webhook/es/route');
  const sendFrench = (type: string, id: string, object: unknown, secret = frSigningSecret, livemode = false) =>
    french.POST(signedRequest('/api/stripe/webhook', type, id, object, secret, livemode));
  const sendSpanish = (type: string, id: string, object: unknown, secret = esSigningSecret, livemode = false) =>
    spanish.POST(signedRequest('/api/stripe/webhook/es', type, id, object, secret, livemode));

  const frenchCheckout = {
    id: 'cs_test_fr_fixture', object: 'checkout.session', livemode: false, currency: 'eur',
    payment_intent: 'pi_fr_fixture', amount_total: 1210, metadata: topupMetadata(1000),
  };
  const spanishSessionId = 'cs_test_es_fixture';
  const spanishIntent = {
    id: 'pi_es_fixture', object: 'payment_intent', livemode: false, currency: 'eur',
    amount_received: 2420, metadata: { ...topupMetadata(2000), stripe_merchant: 'es', checkout_attempt_id: '15000' }, latest_charge: null,
  };
  const spanishInvoice = {
    id: 'in_es_fixture', object: 'invoice', livemode: false, metadata: { kind: 'topup' },
    hosted_invoice_url: 'https://invoice.example/spanish',
    invoice_pdf: 'https://invoice.example/spanish.pdf',
    payments: {
      has_more: false,
      data: [{ status: 'paid', payment: { type: 'payment_intent', payment_intent: 'pi_es_fixture' } }],
    },
  };

  assert.equal((await sendFrench('checkout.session.completed', 'evt_unpaid_fr', {
    ...frenchCheckout, payment_status: 'unpaid',
  })).status, 200);
  assert.equal((await sendSpanish('payment_intent.succeeded', 'evt_wrong_secret', spanishIntent, frSigningSecret)).status, 400);
  assert.equal((await sendSpanish('payment_intent.succeeded', 'evt_wrong_mode', spanishIntent, esSigningSecret, true)).status, 400);

  assert.equal((await sendSpanish('invoice.paid', 'evt_es_invoice', spanishInvoice)).status, 500);
  assert.equal((await postgres.pool.query('SELECT COUNT(*)::int AS count FROM app_receipts')).rows[0].count, 0);

  assert.equal((await sendSpanish('payment_intent.succeeded', 'evt_success_overlap', spanishIntent)).status, 500);
  await postgres.pool.query(
    `INSERT INTO checkout_attempts (id, user_id, ip_hash, amount_cents, mode, outcome, stripe_checkout_session_id, metadata)
     VALUES (15000, $1, 'fixture', 2000, 'express_checkout', 'session_created', $2, $3)`,
    [userId, spanishSessionId, { stripe_merchant: 'es', stripe_livemode: false, currency: 'EUR' }],
  );
  assert.equal((await sendSpanish('checkout.session.completed', 'evt_wrong_session', {
    id: 'cs_test_es_other_fixture', object: 'checkout.session', livemode: false, currency: 'eur',
    payment_status: 'paid', payment_intent: spanishIntent.id, amount_total: 2420, metadata: spanishIntent.metadata,
  })).status, 500);
  assert.equal((await sendSpanish('payment_intent.succeeded', 'evt_success_overlap', spanishIntent)).status, 200);
  assert.equal((await sendSpanish('invoice.paid', 'evt_es_invoice', spanishInvoice)).status, 200);
  const frenchSuccess = { ...frenchCheckout, payment_status: 'paid' };
  assert.equal((await sendFrench('checkout.session.async_payment_succeeded', 'evt_success_overlap', frenchSuccess)).status, 200);
  assert.equal((await sendFrench('checkout.session.completed', 'evt_fr_reordered', frenchSuccess)).status, 200);
  assert.equal((await sendFrench('invoice.paid', 'evt_fr_invoice', {
    id: 'in_fr_fixture',
    object: 'invoice',
    livemode: false,
    payment_intent: 'pi_fr_fixture',
    invoice_pdf: 'https://invoice.example/french.pdf',
  })).status, 200);
  const replay = await sendSpanish('payment_intent.succeeded', 'evt_success_overlap', spanishIntent);
  assert.deepEqual(await replay.json(), { received: true, duplicate: true });
  assert.equal((await sendFrench('invoice.paid', 'evt_wrong_merchant', spanishInvoice)).status, 500);

  const ledger = await postgres.pool.query(
    'SELECT amount_cents, original_amount_cents, currency, original_currency, stripe_invoice_id, stripe_invoice_pdf,'
      + " stripe_checkout_session_id, metadata->>'stripe_merchant' AS merchant FROM app_receipts WHERE user_id = $1 ORDER BY amount_cents",
    [userId],
  );
  assert.deepEqual(ledger.rows.map(row => ({ ...row, original_amount_cents: Number(row.original_amount_cents) })), [
    {
      amount_cents: 1000, original_amount_cents: 1210, currency: 'USD', original_currency: 'EUR',
      stripe_invoice_id: 'in_fr_fixture', stripe_invoice_pdf: 'https://invoice.example/french.pdf', stripe_checkout_session_id: frenchCheckout.id, merchant: 'fr',
    },
    {
      amount_cents: 2000, original_amount_cents: 2420, currency: 'USD', original_currency: 'EUR',
      stripe_invoice_id: 'in_es_fixture', stripe_invoice_pdf: 'https://invoice.example/spanish.pdf', stripe_checkout_session_id: spanishSessionId, merchant: 'es',
    },
  ]);
  assert.equal((await postgres.pool.query(
    'SELECT COUNT(*)::int AS count FROM stripe_webhook_events WHERE processed_at IS NOT NULL',
  )).rows[0].count, 6);

  const attempt = await postgres.pool.query(
    "INSERT INTO checkout_attempts (user_id, ip_hash, amount_cents, mode) VALUES ($1,'fixture',1000,'hosted') RETURNING id",
    [userId],
  );
  const failedFrenchCharge = {
    id: 'ch_fr_declined_fixture', object: 'charge', status: 'failed', livemode: false, amount: 1000,
    metadata: { ...topupMetadata(1000), checkout_attempt_id: attempt.rows[0].id },
  };
  assert.equal((await sendSpanish('charge.failed', 'evt_foreign_failure', failedFrenchCharge)).status, 200);
  assert.equal((await postgres.pool.query(
    "SELECT COUNT(*)::int AS count FROM checkout_interaction_events WHERE event_name='stripe_charge_failed'",
  )).rows[0].count, 0);
  assert.equal((await sendFrench('charge.failed', 'evt_origin_failure', failedFrenchCharge)).status, 200);
  assert.equal((await postgres.pool.query(
    "SELECT COUNT(*)::int AS count FROM checkout_interaction_events WHERE event_name='stripe_charge_failed'",
  )).rows[0].count, 1);

  const failedSession = {
    ...frenchCheckout, id: 'cs_test_fr_failed', payment_status: 'unpaid', status: 'complete',
  };
  await postgres.pool.query(
    `UPDATE checkout_attempts SET stripe_checkout_session_id = $1 WHERE id = $2`,
    [failedSession.id, attempt.rows[0].id],
  );
  const terminalFlag = async () => (await postgres.pool.query(
    "SELECT metadata->>'stripe_terminal_unpaid' AS terminal FROM checkout_attempts WHERE id = $1", [attempt.rows[0].id],
  )).rows[0].terminal;
  assert.equal((await sendSpanish('checkout.session.async_payment_failed', 'evt_async_failed_wrong_owner', failedSession)).status, 200);
  assert.equal(await terminalFlag(), null);
  assert.equal((await sendFrench('checkout.session.async_payment_failed', 'evt_async_failed_origin', failedSession)).status, 200);
  assert.equal(await terminalFlag(), 'true');

  // Adaptive Pricing reports the customer's local amount separately from
  // the integration amount. Neither of those determines the USD wallet units.
  for (const [index, [currency, total, local, presented, first]] of ([
    ['eur', 2178, 'gbp', 1940, 'session'],
    ['eur', 2178, 'ils', 8742, 'intent'],
    ['usd', 2420, 'mga', 112000, 'session'],
    ['usd', 2420, null, null, 'intent'],
  ] as const).entries()) {
    await t.test(`ES ${currency} presented in ${local ?? currency}, ${first} first, credits the same wallet once`, async () => {
      const attemptId = 16000 + index;
      const sessionId = 'cs_test_local_' + index;
      const intentId = 'pi_local_' + index;
      const metadata = { ...topupMetadata(2000), stripe_merchant: 'es', checkout_attempt_id: String(attemptId) };
      const presentment = local ? {
        presentment_details: { presentment_currency: local, presentment_amount: presented },
      } : {};
      await postgres.pool.query(
        `INSERT INTO checkout_attempts (id, user_id, ip_hash, amount_cents, mode, outcome, stripe_checkout_session_id, metadata)
         VALUES ($1, $2, 'fixture', 2000, 'hosted', 'session_created', $3, $4)`,
        [attemptId, userId, sessionId, { stripe_merchant: 'es', stripe_livemode: false, currency: currency.toUpperCase() }],
      );
      const session = {
        id: sessionId, object: 'checkout.session', livemode: false, payment_status: 'paid',
        currency, amount_total: total, payment_intent: intentId, metadata, ...presentment,
      };
      const intent = { ...spanishIntent, id: intentId, amount_received: total, currency, metadata, ...presentment };
      const complete = () => sendSpanish('checkout.session.completed', 'evt_local_cs_' + index, session);
      const succeed = () => sendSpanish('payment_intent.succeeded', 'evt_local_pi_' + index, intent);
      for (const deliver of (first === 'session' ? [complete, succeed] : [succeed, complete])) {
        assert.equal((await deliver()).status, 200);
      }
      assert.equal((await (await complete()).json()).duplicate, true);
      assert.equal((await sendSpanish('invoice.paid', 'evt_local_invoice_' + index, {
        id: 'in_local_' + index, object: 'invoice', livemode: false, payment_intent: intentId,
        invoice_pdf: 'https://invoice.example/local-' + index + '.pdf', metadata: { kind: 'topup' },
      })).status, 200);
      const refund = {
        id: 'ch_local_' + index, object: 'charge', livemode: false, currency, payment_intent: intentId,
        amount_refunded: index % 2 ? total : 500, metadata,
      };
      const refundId = 'evt_local_refund_' + index;
      assert.equal((await sendFrench('charge.refunded', refundId, refund)).status, 400);
      assert.equal((await sendSpanish('charge.refunded', refundId, refund)).status, 200);
      assert.equal((await (await sendSpanish('charge.refunded', refundId, refund)).json()).duplicate, true);
      const { rows } = await postgres.pool.query(
        `SELECT amount_cents, currency, original_amount_cents::int AS original, original_currency,
           stripe_checkout_session_id AS session, stripe_invoice_id AS invoice, metadata->>'stripe_merchant' AS merchant
         FROM app_receipts WHERE stripe_payment_intent_id = $1 OR stripe_checkout_session_id = $2`,
        [intentId, sessionId],
      );
      assert.deepEqual(rows, [{
        amount_cents: 2000, currency: 'USD', original: total, original_currency: currency.toUpperCase(),
        session: sessionId, invoice: 'in_local_' + index, merchant: 'es',
      }]);
    });
  }
});
