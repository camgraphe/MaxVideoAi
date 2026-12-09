/** Card-funded runs have their own charge/refund history and never fund the wallet. */
export function walletFundedReceiptSql(receipt?: 'r'): string {
  const prefix = receipt ? `${receipt}.` : '';
  // Transaction history can still read older schemas without Stripe reference columns.
  const reference = (column: string) => receipt ? `(to_jsonb(${receipt})->>'${column}')` : column;
  return `(${prefix}type = 'topup' OR (
    ${reference('stripe_payment_intent_id')} IS NULL AND ${reference('stripe_charge_id')} IS NULL
    AND COALESCE(${prefix}metadata->>'original_stripe_payment_intent_id', '') = ''
    AND COALESCE(${prefix}metadata->>'original_stripe_charge_id', '') = ''
  ))`;
}

export const WALLET_FUNDED_RECEIPT_SQL = walletFundedReceiptSql();
