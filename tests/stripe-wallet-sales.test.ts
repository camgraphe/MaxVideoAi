import assert from 'node:assert/strict';
import test from 'node:test';
import type Stripe from 'stripe';
import { selectWalletSalesMerchant, verifySpanishWalletAccount, type WalletSalesControl } from '../frontend/server/stripe-wallet-sales';

const cutover = new Date('2026-12-31T23:00:00Z');
const armed: WalletSalesControl = { cutover_at: cutover, es_approved: true, paused: false };
const select = (control: WalletSalesControl | null, instant: string) => selectWalletSalesMerchant(control, Date.parse(instant));

test('the French drain starts 35 minutes before midnight in Alicante', () => {
  assert.equal(select(armed, '2026-12-31T22:24:59.999Z'), 'fr');
  assert.equal(select(armed, '2026-12-31T22:25:00Z'), 'paused');
  assert.equal(select(armed, '2026-12-31T22:59:59.999Z'), 'paused');
  assert.equal(select(armed, '2026-12-31T23:00:00Z'), 'es');
});

test('approval is explicit and the pause takes precedence over either account', () => {
  assert.equal(select({ ...armed, es_approved: false }, '2027-01-02T10:00:00Z'), 'paused');
  assert.equal(select({ ...armed, paused: true }, '2026-12-30T10:00:00Z'), 'paused');
  assert.equal(select({ ...armed, paused: true }, '2027-01-02T10:00:00Z'), 'paused');
  assert.equal(select({ cutover_at: null, es_approved: false, paused: false }, '2027-01-02T10:00:00Z'), 'fr');
  assert.equal(select(null, '2027-01-02T10:00:00Z'), 'paused');
});

test('Spanish sales require an explicitly active live card capability', async () => {
  const account = {
    id: 'acct_fixture_es',
    country: 'ES',
    charges_enabled: true,
    payouts_enabled: true,
    details_submitted: true,
    requirements: { disabled_reason: null, past_due: [] },
  };
  const credentials = {
    accountId: account.id,
    secretKey: 'sk_live_local_account_fixture',
    publishableKey: 'pk_live_local_account_fixture',
    signingSecret: 'whsec_local_account_fixture',
    livemode: true,
  };
  const withCards = (card_payments?: 'active' | 'inactive' | 'pending') => ({
    accounts: { retrieve: async () => ({ ...account, capabilities: { card_payments } }) },
  }) as unknown as Pick<Stripe, 'accounts'>;

  for (const cardPayments of ['inactive', 'pending', undefined] as const) {
    assert.equal(await verifySpanishWalletAccount(withCards(cardPayments), credentials), false);
  }
  assert.equal(await verifySpanishWalletAccount(withCards('active'), credentials), true);
  assert.equal(await verifySpanishWalletAccount(withCards('inactive'), {
    ...credentials, secretKey: 'sk_test_local_account_fixture', livemode: false,
  }), true, 'a sandbox can exercise the routing while live cards are disabled');
});
