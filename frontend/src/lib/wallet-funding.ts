/** Card-funded runs have their own charge/refund history and never fund the wallet. */
export const WALLET_FUNDED_RECEIPT_SQL = `(type = 'topup' OR (
  stripe_payment_intent_id IS NULL AND stripe_charge_id IS NULL
  AND COALESCE(metadata->>'original_stripe_payment_intent_id', '') = ''
  AND COALESCE(metadata->>'original_stripe_charge_id', '') = ''
))`;

/** Full job prices stay on receipts. Only their unrestricted part moves the ordinary balance. */
export const UNRESTRICTED_RECEIPT_CENTS_SQL = `(amount_cents - COALESCE((metadata->>'creator_applied_cents')::int, 0))`;

export const CREATOR_AVAILABLE_CENTS_SQL = `(CASE WHEN type = 'discount' AND metadata ? 'creator_issue'
  AND (metadata->>'creator_expires_at')::timestamptz > statement_timestamp()
  THEN (metadata->>'creator_remaining_cents')::int ELSE 0 END)`;
