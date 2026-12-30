import assert from 'node:assert/strict';
import test from 'node:test';
import type Stripe from 'stripe';
import { isTerminalUnpaidCheckout } from '../frontend/server/stripe-wallet-transition';

const session = (fields: Record<string, unknown>) => fields as unknown as Stripe.Checkout.Session;

test('only an expired or definitively canceled unpaid Stripe session can be superseded', () => {
  assert.equal(isTerminalUnpaidCheckout(session({ status: 'expired', payment_status: 'unpaid' })), true);
  assert.equal(isTerminalUnpaidCheckout(session({ status: 'open', payment_status: 'unpaid' })), false);
  assert.equal(isTerminalUnpaidCheckout(session({
    status: 'expired', payment_status: 'unpaid', payment_intent: 'pi_unexpanded',
  })), false);
  assert.equal(isTerminalUnpaidCheckout(session({ status: 'complete', payment_status: 'paid' })), false);
  assert.equal(isTerminalUnpaidCheckout(session({
    status: 'complete', payment_status: 'unpaid', payment_intent: { status: 'processing' },
  })), false);
  assert.equal(isTerminalUnpaidCheckout(session({
    status: 'complete', payment_status: 'unpaid', payment_intent: { status: 'canceled' },
  })), true);
});
