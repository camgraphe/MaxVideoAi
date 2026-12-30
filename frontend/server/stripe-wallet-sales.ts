import type Stripe from 'stripe';
import type { TransactionQueryExecutor } from '@/lib/db';
import { ENV } from '@/lib/env';
import { stripeMerchantCredentials, type StripeMerchant, type StripeMerchantCredentials } from './stripe-merchant';

export type WalletSalesControl = {
  cutover_at: Date | null;
  es_approved: boolean;
  paused: boolean;
};

const FRENCH_CHECKOUT_DRAIN_MS = 35 * 60 * 1000;
const ACCOUNT_CHECK_TTL_MS = 60 * 1000;
let spanishAccountCheck: { credentials: StripeMerchantCredentials; expiresAt: number } | null = null;

export const walletSalesControlEnabled = ENV.STRIPE_WALLET_SALES_CONTROL_ENABLED === 'true';

export function selectWalletSalesMerchant(control: WalletSalesControl | null, now: number): StripeMerchant | 'paused' {
  if (!control || control.paused) return 'paused';
  if (!control.cutover_at) return 'fr';
  const cutover = control.cutover_at.getTime();
  if (!Number.isFinite(cutover)) return 'paused';
  if (now < cutover - FRENCH_CHECKOUT_DRAIN_MS) return 'fr';
  return now >= cutover && control.es_approved ? 'es' : 'paused';
}

export async function lockWalletSalesControl(executor: TransactionQueryExecutor): Promise<WalletSalesControl | null> {
  const rows = await executor.query<WalletSalesControl>(
    `SELECT cutover_at, es_approved, paused FROM stripe_wallet_sales_control WHERE singleton FOR SHARE`,
  );
  return rows[0] ?? null;
}

function publishableKeyMatchesMode(key: string | undefined, livemode: boolean): boolean {
  return typeof key === 'string' && key.startsWith(livemode ? 'pk_live_' : 'pk_test_');
}

export function spanishWalletCheckoutCredentials(): StripeMerchantCredentials | null {
  const fr = stripeMerchantCredentials('fr');
  const es = stripeMerchantCredentials('es');
  if (!es?.accountId || !es.signingSecret || !fr?.accountId || !fr.signingSecret) return null;
  if (es.accountId === fr.accountId || es.publishableKey === fr.publishableKey) return null;
  if (!publishableKeyMatchesMode(es.publishableKey, es.livemode)) return null;
  return es;
}

export async function verifySpanishWalletAccount(stripe: Pick<Stripe, 'accounts'>, credentials: StripeMerchantCredentials): Promise<boolean> {
  const current = spanishAccountCheck;
  if (current && current.expiresAt > Date.now()
    && current.credentials.secretKey === credentials.secretKey
    && current.credentials.accountId === credentials.accountId) return true;

  const account = await stripe.accounts.retrieve();
  const valid = account.id === credentials.accountId && account.country === 'ES'
    && (!credentials.livemode || (
      account.details_submitted && account.charges_enabled && account.payouts_enabled
      && account.capabilities?.card_payments === 'active'
      && !account.requirements?.disabled_reason && !account.requirements?.past_due?.length
    ));
  if (valid) spanishAccountCheck = { credentials, expiresAt: Date.now() + ACCOUNT_CHECK_TTL_MS };
  return valid;
}
