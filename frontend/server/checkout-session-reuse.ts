import type Stripe from 'stripe';
import { query } from '@/lib/db';
import { WALLET_EXPRESS_TAX_ADDRESS_POLICY } from '@/lib/stripe-checkout';
import type { StripeMerchantScope } from '@/server/stripe-merchant';
import {
  matchesWalletAttribution,
  type NormalizedWalletAttribution,
} from '@/server/wallet-attribution';

export const EXPRESS_CHECKOUT_REUSE_WINDOW_SECONDS = 30 * 60;

type CheckoutSessionReuseRow = {
  id: number | string;
  stripe_checkout_session_id: string | null;
};

type StripeCheckoutSessionRetriever = Pick<Stripe, 'checkout'>;

export type ReusableStripeCheckoutSessionInput = {
  stripeMerchant?: StripeMerchantScope['stripeMerchant'];
  billingAddressCollection?: Stripe.Checkout.Session['billing_address_collection'];
  openAIMetadata?: Record<string, string>;
  attribution?: NormalizedWalletAttribution | null;
  clientSecret?: string | null;
  created?: number | null;
  expiresAt?: number | null;
  metadata?: Record<string, string> | null;
  now?: number;
  paymentStatus?: string | null;
  status?: string | null;
};

export function isReusableStripeCheckoutSession({
  stripeMerchant,
  billingAddressCollection,
  openAIMetadata = {},
  attribution,
  clientSecret,
  expiresAt,
  metadata,
  now = Math.floor(Date.now() / 1000),
  paymentStatus,
  status,
}: ReusableStripeCheckoutSessionInput): boolean {
  if (stripeMerchant === 'es' && (metadata?.stripe_merchant !== 'es' || billingAddressCollection !== 'required')) {
    return false;
  }
  const expiresAtSeconds = typeof expiresAt === 'number' && Number.isFinite(expiresAt) ? expiresAt : null;
  return Boolean(
    clientSecret &&
      metadata?.wallet_express_tax_address === WALLET_EXPRESS_TAX_ADDRESS_POLICY &&
      status === 'open' &&
      paymentStatus === 'unpaid' &&
      expiresAtSeconds !== null &&
      expiresAtSeconds > now &&
      ['openai_conversion_version','openai_oppref','openai_click_at','openai_consent_at','openai_policy_version']
        .every(key => (metadata?.[key] ?? '') === (openAIMetadata[key] ?? '')) &&
      matchesWalletAttribution(metadata ?? {}, attribution ?? null)
  );
}

export async function findReusableExpressCheckoutSession(
  stripe: StripeCheckoutSessionRetriever,
  {
    amountCents,
    attribution,
    openAIMetadata,
    currency,
    userId,
    scope = {},
  }: {
    amountCents: number;
    attribution?: NormalizedWalletAttribution | null;
    openAIMetadata?: Record<string, string>;
    currency: string;
    userId: string;
    hasCompletedTopUp?: boolean;
    scope?: StripeMerchantScope;
  }
): Promise<{ checkoutAttemptId: number; clientSecret: string; expiresAt: number; id: string } | null> {
  const rows = await query<CheckoutSessionReuseRow>(
    `SELECT id, stripe_checkout_session_id
       FROM checkout_attempts
      WHERE user_id = $1
        AND amount_cents = $2
        AND mode = 'express_checkout'
        AND outcome = 'session_created'
        AND stripe_checkout_session_id IS NOT NULL
        AND metadata->>'currency' = $3
        AND metadata->>'checkoutUiMode' = 'elements'
        AND created_at >= NOW() - ($4::int * INTERVAL '1 second')
        AND COALESCE(metadata->>'stripe_merchant', 'fr') = $5
        AND ($6::text IS NULL OR COALESCE(metadata->>'stripe_livemode',
          CASE WHEN LEFT(stripe_checkout_session_id, 8) = 'cs_test_' THEN 'false'
               WHEN LEFT(stripe_checkout_session_id, 8) = 'cs_live_' THEN 'true'
               ELSE $6 END) = $6)
        AND NOT EXISTS (
          SELECT 1 FROM checkout_interaction_events event
           WHERE event.user_id = $1
             AND (event.event_name = 'stripe_failed_card_cooldown_started'
               OR (event.event_name = 'stripe_checkout_session_expired_for_failed_cards'
                 AND event.metadata->>'cooldown_started_separately' IS DISTINCT FROM 'true'))
             AND event.created_at >= NOW() - INTERVAL '30 minutes'
        )
      ORDER BY created_at DESC
      LIMIT 3`,
    [userId, amountCents, currency.toUpperCase(), EXPRESS_CHECKOUT_REUSE_WINDOW_SECONDS,
      scope.stripeMerchant ?? 'fr', scope.stripeLiveMode == null ? null : String(scope.stripeLiveMode)]
  );

  const now = Math.floor(Date.now() / 1000);
  for (const row of rows) {
    const sessionId = row.stripe_checkout_session_id;
    if (!sessionId) continue;
    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (
        isReusableStripeCheckoutSession({
          stripeMerchant: scope.stripeMerchant,
          billingAddressCollection: session.billing_address_collection,
          openAIMetadata,
          attribution,
          clientSecret: session.client_secret,
          expiresAt: session.expires_at,
          metadata: session.metadata,
          now,
          paymentStatus: session.payment_status,
          status: session.status,
        })
      ) {
        return { checkoutAttemptId: Number(row.id), clientSecret: session.client_secret as string, expiresAt: session.expires_at, id: session.id };
      }
    } catch (error) {
      console.warn('[payments] failed to inspect reusable express checkout session', {
        sessionId,
        error: error instanceof Error ? error.message : 'unknown_error',
      });
    }
  }

  return null;
}
