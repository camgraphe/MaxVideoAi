import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeWalletTopUpAmountCents } from '../frontend/src/lib/stripe-checkout';
import { normalizeCheckoutInteractionEventPayload } from '../frontend/server/checkout-events';

test('a top-up outside the checkout storage range is rejected, never rounded into a payable amount', () => {
  for (const value of [999999999999900, '999999999999900', 2147483648, 2147483647.6, -999999999999900]) {
    assert.equal(normalizeWalletTopUpAmountCents(value), null, String(value));
  }
  assert.equal(normalizeWalletTopUpAmountCents(2147483647), 2147483647);
  assert.equal(normalizeWalletTopUpAmountCents('1234'), 1234);
});

test('out-of-range amounts do not erase the checkout event or overflow the INSERT', () => {
  const event = { eventName: 'express_checkout_unavailable', metadata: { loadPhase: 'session_preparation' } };
  for (const amountCents of [999999999999900, '2147483648', 2147483647.6]) {
    const normalized = normalizeCheckoutInteractionEventPayload({ ...event, amountCents });
    assert.equal(normalized?.amountCents, null);
    assert.equal(normalized?.metadata?.loadPhase, 'session_preparation');
    assert.equal(normalized?.metadata?.amountOutOfRange, true);
  }
  for (const amountCents of [0, 1234, 2147483647]) {
    const normalized = normalizeCheckoutInteractionEventPayload({ ...event, amountCents });
    assert.equal(normalized?.amountCents, amountCents);
    assert.deepEqual(normalized?.metadata, event.metadata);
  }
});
