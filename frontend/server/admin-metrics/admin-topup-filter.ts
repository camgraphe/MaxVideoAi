/** Keep manual wallet grants out of customer activity without changing ledger records. */
export function manualAdminCreditExclusionClause(exclude: boolean, alias: '' | 'r.' = ''): string {
  return exclude ? `AND (${alias}type <> 'topup' OR COALESCE(${alias}metadata ->> 'reason', '') <> 'manual_admin_topup')` : '';
}
