const checkoutSession = `COALESCE(
  NULLIF(to_jsonb(r)->>'stripe_checkout_session_id', ''),
  NULLIF(r.metadata->>'sessionId', ''),
  NULLIF(r.metadata->>'session_id', '')
)`;

// Use a complete amount/currency pair from one source. The last row tracks a
// valid Stripe reference with missing amount evidence, including legacy data.
export const STRIPE_TOPUP_PAYMENT_JOIN = `
  LEFT JOIN LATERAL (
    SELECT TRUE AS recorded, candidate.amount::bigint AS amount_cents, UPPER(candidate.currency) AS currency
    FROM (VALUES
      (1, r.metadata->>'settlement_amount_cents', r.metadata->>'settlement_currency'),
      (2, to_jsonb(r)->>'original_amount_cents', to_jsonb(r)->>'original_currency'),
      (3, NULL, NULL)
    ) AS candidate(priority, amount, currency)
    WHERE r.type = 'topup'
      AND (NULLIF(to_jsonb(r)->>'stripe_payment_intent_id', '') IS NOT NULL
        OR NULLIF(to_jsonb(r)->>'stripe_charge_id', '') IS NOT NULL
        OR starts_with(${checkoutSession}, 'cs_'))
      AND NOT starts_with(COALESCE(${checkoutSession}, ''), 'cs_test_')
      AND COALESCE(r.metadata->>'stripe_livemode', '') <> 'false'
      AND COALESCE(r.metadata->>'ledger_only', '') <> 'true'
      AND COALESCE(r.metadata->>'reason', '') <> 'manual_admin_topup'
      AND (candidate.priority = 3 OR (
        candidate.amount ~ '^[1-9][0-9]{0,13}$' AND candidate.currency ~ '^[A-Za-z]{3}$'
      ))
    ORDER BY candidate.priority
    LIMIT 1
  ) stripe_payment ON TRUE
`;
