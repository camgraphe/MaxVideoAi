import Stripe from 'stripe';
import { query } from '@/lib/db';
import { type StripeMerchant, stripeMerchantCredentials, STRIPE_DOCUMENT_API_VERSION } from './stripe-merchant';

const CHECKOUTS_PER_REVIEW = 12;

type PriorCheckout = {
  id: string;
  stripe_checkout_session_id: string;
};

export function isTerminalUnpaidCheckout(session: Stripe.Checkout.Session): boolean {
  if (session.payment_status !== 'unpaid') return false;
  if (typeof session.payment_intent === 'string') return false;
  const intent = session.payment_intent;
  if (intent && ['processing', 'succeeded', 'requires_capture'].includes(intent.status)) return false;
  return session.status === 'expired' || (session.status === 'complete' && intent?.status === 'canceled');
}

async function markTerminalUnpaidCheckout(merchant: StripeMerchant, session: Pick<Stripe.Checkout.Session, 'id' | 'livemode'>): Promise<void> {
  await query(
    `UPDATE checkout_attempts
        SET metadata = COALESCE(metadata, '{}'::jsonb) || '{"stripe_terminal_unpaid":true}'::jsonb
      WHERE stripe_checkout_session_id = $1 AND COALESCE(metadata->>'stripe_merchant', 'fr') = $2
        AND COALESCE(metadata->>'stripe_livemode', $3) = $3`,
    [session.id, merchant, String(session.livemode)],
  );
}

export async function recordAsyncCheckoutFailure(session: Stripe.Checkout.Session, merchant: StripeMerchant): Promise<void> {
  if (process.env.DATABASE_URL && session.metadata?.kind === 'topup' && session.payment_status === 'unpaid') {
    await markTerminalUnpaidCheckout(merchant, session);
  }
}

/**
 * Across a merchant transition, a buyer must resolve a still-payable or pending
 * checkout for the same credit amount before opening it on the other merchant.
 */
export async function canStartCheckoutAfterMerchantChange({
  stripe,
  merchant,
  userId,
  amountCents,
  livemode,
}: {
  stripe: Pick<Stripe, 'checkout'> | null;
  merchant: StripeMerchant;
  userId: string;
  amountCents: number;
  livemode: boolean;
}): Promise<boolean> {
  const priorMerchant = merchant === 'es' ? 'fr' : 'es';
  const pending = await query<PriorCheckout>(
    `SELECT attempt.id::text, attempt.stripe_checkout_session_id
       FROM checkout_attempts attempt
      WHERE attempt.user_id = $1 AND attempt.amount_cents = $2
        AND COALESCE(attempt.metadata->>'stripe_merchant', 'fr') = $3
        AND attempt.stripe_checkout_session_id IS NOT NULL
        AND COALESCE(attempt.metadata->>'stripe_livemode',
          CASE WHEN LEFT(attempt.stripe_checkout_session_id, 8) = 'cs_test_' THEN 'false'
               WHEN LEFT(attempt.stripe_checkout_session_id, 8) = 'cs_live_' THEN 'true'
               ELSE $4 END) = $4
        AND attempt.metadata->>'stripe_terminal_unpaid' IS DISTINCT FROM 'true'
        AND NOT EXISTS (
          SELECT 1 FROM app_receipts receipt
          WHERE receipt.user_id = attempt.user_id AND receipt.type = 'topup'
            AND COALESCE(receipt.metadata->>'stripe_livemode', $4) = $4
            AND (
              COALESCE(receipt.stripe_checkout_session_id,
                receipt.metadata->>'sessionId', receipt.metadata->>'session_id') = attempt.stripe_checkout_session_id
              OR (receipt.stripe_payment_intent_id = attempt.metadata->>'stripe_reconciled_intent'
                  AND receipt.amount_cents = attempt.amount_cents
                  AND COALESCE(receipt.stripe_checkout_session_id,
                    receipt.metadata->>'sessionId', receipt.metadata->>'session_id') IS NULL)
            )
            AND COALESCE(receipt.metadata->>'stripe_merchant', 'fr') = $3
        )
      ORDER BY attempt.id DESC
      LIMIT $5`,
    [userId, amountCents, priorMerchant, String(livemode), CHECKOUTS_PER_REVIEW + 1],
  );
  if (pending.length === 0) return true;
  if (!stripe) return false;

  const results = await Promise.all(pending.slice(0, CHECKOUTS_PER_REVIEW).map(async (attempt) => {
    const session = await stripe.checkout.sessions.retrieve(attempt.stripe_checkout_session_id, {
      expand: ['payment_intent'],
    });
    if (session.id !== attempt.stripe_checkout_session_id || session.livemode !== livemode) return false;
    if (isTerminalUnpaidCheckout(session)) {
      await markTerminalUnpaidCheckout(priorMerchant, session);
      return true;
    }

    const intent = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id;
    if (!intent || session.payment_status !== 'paid') return false;
    // A legacy payment may have only a PaymentIntent receipt. Remember Stripe's
    // mapping on the attempt so bounded reviews advance, rechecking the receipt
    // on every pass without changing the historical ledger.
    const receipt = await query(
      `UPDATE checkout_attempts attempt
          SET metadata = COALESCE(attempt.metadata, '{}'::jsonb)
                         || jsonb_build_object('stripe_reconciled_intent', $2::text)
         FROM app_receipts receipt
        WHERE attempt.id = $5 AND attempt.stripe_checkout_session_id = $6
          AND attempt.user_id = $1 AND attempt.amount_cents = $7
          AND COALESCE(attempt.metadata->>'stripe_merchant', 'fr') = $3
          AND COALESCE(attempt.metadata->>'stripe_livemode', $4) = $4
          AND receipt.user_id = attempt.user_id AND receipt.type = 'topup'
          AND receipt.amount_cents = attempt.amount_cents AND receipt.stripe_payment_intent_id = $2
          AND COALESCE(receipt.stripe_checkout_session_id,
            receipt.metadata->>'sessionId', receipt.metadata->>'session_id', $6) = $6
          AND COALESCE(receipt.metadata->>'stripe_merchant', 'fr') = $3
          AND COALESCE(receipt.metadata->>'stripe_livemode', $4) = $4 RETURNING attempt.id`,
      [userId, intent, priorMerchant, String(livemode), attempt.id, session.id, amountCents],
    );
    return receipt.length === 1;
  }));
  return pending.length <= CHECKOUTS_PER_REVIEW && results.every(Boolean);
}

export function previousCheckoutStripe(merchant: StripeMerchant): Pick<Stripe, 'checkout'> | null {
  const prior = stripeMerchantCredentials(merchant === 'es' ? 'fr' : 'es');
  return prior ? new Stripe(prior.secretKey, { apiVersion: STRIPE_DOCUMENT_API_VERSION, timeout: 5000 }) : null;
}
