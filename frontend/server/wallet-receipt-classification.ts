/** Payment-credit reversals change the wallet, but are not generation spending. */
export function creditReversalSql(alias?: 'r') {
  return `COALESCE(${alias ? 'r.' : ''}metadata ->> 'reason', '') IN (
  'fraud_credit_reversal',
  'customer_payment_refund_credit_reversal',
  'erroneous_refund_credit_reversal'
)`;

}

export const CREDIT_REVERSAL_SQL = creditReversalSql();
export const RENDER_CHARGE_SQL = `type = 'charge' AND NOT (${CREDIT_REVERSAL_SQL})`;

export function adminUsdReceiptSql(alias?: 'r'): string {
  const currency = alias ? `${alias}.currency` : 'currency';
  return `(${currency} IS NULL OR UPPER(${currency}) = 'USD')`;
}
