/** Payment-credit reversals change the wallet, but are not generation spending. */
export const CREDIT_REVERSAL_SQL = `COALESCE(metadata ->> 'reason', '') IN (
  'fraud_credit_reversal',
  'customer_payment_refund_credit_reversal',
  'erroneous_refund_credit_reversal'
)`;

export const RENDER_CHARGE_SQL = `type = 'charge' AND NOT (${CREDIT_REVERSAL_SQL})`;

export const ADMIN_USD_RECEIPT_SQL = `(r.currency IS NULL OR UPPER(r.currency) = 'USD')`;
