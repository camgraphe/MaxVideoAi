import assert from 'node:assert/strict';
import test from 'node:test';
import type Stripe from 'stripe';

import {
  buildInvoiceDocumentSyncFields,
  createInvoicePaidHandler,
} from '../frontend/app/api/stripe/webhook/_lib/stripe-webhook-invoice-events.ts';

test('paid invoice maps the identity and final customer document fields', () => {
  const fields = buildInvoiceDocumentSyncFields({
    id: 'in_topup',
    customer: { id: 'cus_topup' },
    payment_intent: 'pi_topup',
    hosted_invoice_url: 'https://invoice.example/topup',
    invoice_pdf: 'https://invoice.example/topup.pdf',
  } as unknown as Stripe.Invoice);

  assert.deepEqual(fields, {
    stripePaymentIntentId: 'pi_topup',
    stripeCustomerId: 'cus_topup',
    stripeInvoiceId: 'in_topup',
    stripeHostedInvoiceUrl: 'https://invoice.example/topup',
    stripeInvoicePdf: 'https://invoice.example/topup.pdf',
  });
});

test('paid invoice handler only synchronizes document fields', async () => {
  const calls: unknown[] = [];
  const handler = createInvoicePaidHandler(async (fields) => {
    calls.push(fields);
    return true;
  });
  await handler({
    id: 'in_topup',
    customer: 'cus_topup',
    payment_intent: 'pi_topup',
    hosted_invoice_url: 'https://invoice.example/topup',
    invoice_pdf: 'https://invoice.example/topup.pdf',
  } as unknown as Stripe.Invoice);

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], buildInvoiceDocumentSyncFields({
    id: 'in_topup',
    customer: 'cus_topup',
    payment_intent: 'pi_topup',
    hosted_invoice_url: 'https://invoice.example/topup',
    invoice_pdf: 'https://invoice.example/topup.pdf',
  } as unknown as Stripe.Invoice));
});

test('a wallet invoice delivered before its top-up remains retryable until the receipt exists', async () => {
  let receiptExists = false;
  const handler = createInvoicePaidHandler(async () => receiptExists);
  const invoice = { id: 'in_early', payment_intent: 'pi_early', metadata: { kind: 'topup' } } as unknown as Stripe.Invoice;
  await assert.rejects(handler(invoice), /receipt.*not.*available/i);
  receiptExists = true;
  await handler(invoice);
});

test('an unrelated invoice without a wallet receipt is acknowledged', async () => {
  const handler = createInvoicePaidHandler(async () => false);
  await handler({ id: 'in_other', metadata: {} } as Stripe.Invoice);
});

test('Basil invoices identify the single paid payment intent when payments are expanded', () => {
  const invoice = {
    id: 'in_basil', payments: { has_more: false, data: [
      { status: 'open', payment: { type: 'payment_intent', payment_intent: 'pi_unpaid' } },
      { status: 'paid', payment: { type: 'payment_intent', payment_intent: { id: 'pi_paid' } } },
    ] },
  } as unknown as Stripe.Invoice;

  assert.equal(buildInvoiceDocumentSyncFields(invoice).stripePaymentIntentId, 'pi_paid');
});

test('an unexpanded Basil invoice resolves its payment from the same Stripe account', async () => {
  const retrieved: string[] = [];
  const linked: Array<string | null | undefined> = [];
  const handler = createInvoicePaidHandler(async (fields, scope) => {
    assert.equal(scope?.stripeMerchant, 'es');
    assert.equal(scope?.stripeLiveMode, false);
    linked.push(fields.stripePaymentIntentId);
    return fields.stripePaymentIntentId === 'pi_paid';
  });
  const invoice = { id: 'in_unexpanded', livemode: false, metadata: { kind: 'topup' } } as Stripe.Invoice;
  const stripe = { invoices: { retrieve: async (id: string) => {
    retrieved.push(id);
    return { ...invoice, payment_intent: 'pi_paid' };
  } } } as unknown as Stripe;

  await handler(invoice, { stripe, stripeMerchant: 'es' });

  assert.deepEqual(retrieved, ['in_unexpanded']);
  assert.deepEqual(linked, [null, 'pi_paid']);
});
