import { createHash } from 'node:crypto';
import { query } from '@/lib/db';
import { MILO_PACK_JOB_PREFIX, MILO_PACK_PRODUCT_KEY } from '@/lib/admin/transaction-review';
import { adminReportingWindow } from '@/lib/admin/reporting-window';
import { ADMIN_EXCLUDED_USER_IDS } from '@/lib/admin/exclusions';
import { manualAdminCreditExclusionClause } from '@/server/admin-metrics/admin-topup-filter';
import { walletFundedReceiptSql } from '@/lib/wallet-funding';
import { adminUsdReceiptSql, creditReversalSql } from '@/server/wallet-receipt-classification';
import {
  TransactionHistoryInputError,
  parseTransactionHistoryParams,
  transactionHistoryParams,
  type TransactionHistoryQuery,
  type TransactionHistoryPage,
} from '@/lib/admin/transaction-history';
import { transactionSelectForCurrentSchema } from './projection';
import { hydrateTransactionRows } from './read-model';
import type { RawTransactionRow } from './types';

type Cursor = { at: string; id: string; scope: string; from: string | null; to: string; back?: boolean; offset?: number };
const validId = (value: unknown): value is string =>
  typeof value === 'string' && /^[1-9]\d{0,18}$/.test(value) && BigInt(value) <= BigInt('9223372036854775807');
const validDate = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3,6}Z$/.test(value) &&
  Number.isFinite(Date.parse(value));
function historyScope(input: TransactionHistoryQuery) {
  const scope = [input.period, input.type, input.query];
  if (input.order === 'asc') scope.push('asc');
  return createHash('sha256')
    .update(JSON.stringify(input.report ? [...scope, input.report] : scope))
    .digest('hex');
}
function decodeCursor(value: string, scope: string): Cursor {
  try {
    if (value.length > 1500) throw Error();
    const cursor = JSON.parse(Buffer.from(value, 'base64url').toString());
    if (
      cursor.scope !== scope ||
      (cursor.back !== undefined && typeof cursor.back !== 'boolean') ||
      (cursor.offset !== undefined && (!Number.isSafeInteger(cursor.offset) || cursor.offset < 0 || cursor.offset > 1e12)) ||
      !validId(cursor.id) ||
      !validDate(cursor.at) ||
      !validDate(cursor.to) ||
      (cursor.from !== null && !validDate(cursor.from))
    )
      throw Error();
    return cursor;
  } catch {
    throw new TransactionHistoryInputError('Invalid history cursor. Start from the first page.');
  }
}
export async function fetchTransactionHistory(
  input: TransactionHistoryQuery,
  now = new Date(),
): Promise<TransactionHistoryPage> {
  const filters = parseTransactionHistoryParams(transactionHistoryParams(input));
  const scope = historyScope(filters);
  const cursor = filters.cursor ? decodeCursor(filters.cursor, scope) : null;
  const window = adminReportingWindow(filters.period, now);
  const from = filters.report?.from ?? (cursor ? cursor.from : filters.period === 'all' ? null : window.from);
  const to = filters.report?.to ?? cursor?.to ?? window.to;
  const values: unknown[] = [];
  const bind = (value: unknown) => {
    values.push(value);
    return `$${values.length}`;
  };
  const where = [`r.created_at${filters.report ? '<' : '<='}${bind(to)}::timestamptz`];
  if (from) where.push(`r.created_at>=${bind(from)}::timestamptz`);
  const excludeAdmin = filters.report?.excludeAdmin === true;
  if (excludeAdmin) where.push(`(r.user_id IS NULL OR r.user_id::text <> ALL(${bind(ADMIN_EXCLUDED_USER_IDS)}::text[]))`);
  if (filters.report?.activityOnly) {
    // Match the overview exactly, including card-funded runs and excluding credit reversals.
    where.push(`r.type IN ('topup','charge','refund') AND ${adminUsdReceiptSql('r')}
      AND (r.type <> 'charge' OR NOT (${creditReversalSql('r')}))`);
  } else if (filters.report?.walletOnly) {
    where.push(`r.type IN ('topup', 'charge', 'refund') AND ${adminUsdReceiptSql('r')} AND ${walletFundedReceiptSql('r')}`);
  }
  if (filters.type === 'attention')
    where.push(
      `((r.job_id IS NOT NULL AND COALESCE(to_jsonb(r) ->> 'billing_product_key', '') <> '${MILO_PACK_PRODUCT_KEY}' AND r.job_id NOT LIKE '${MILO_PACK_JOB_PREFIX}%' AND j.status IS NULL AND j.payment_status IS NULL AND j.engine_label IS NULL AND j.video_url IS NULL) OR (r.type='charge' AND r.amount_cents<=0))`,
    );
  else if (filters.type === 'failed') {
    where.push(`r.type='charge' AND j.status='failed' AND NOT EXISTS (
      SELECT 1 FROM app_receipts rr WHERE rr.type='refund'
      AND (rr.job_id = r.job_id OR rr.metadata->>'original_receipt_id' = r.id::text)
    )`);
  } else if (filters.type !== 'all') where.push(`r.type=${bind(filters.type)}`);
  if (/^#[1-9]\d{0,18}$/.test(filters.query)) {
    where.push(`r.id::text=${bind(filters.query.slice(1))}`);
  } else if (filters.query) {
    const pattern = bind('%' + filters.query.replace(/[\\%_]/g, '\\$&') + '%');
    where.push(
      `concat_ws(' ',r.id::text,r.user_id::text,r.job_id,r.description,j.engine_label,j.status,j.payment_status,r.type) ILIKE ${pattern} ESCAPE '\\'`,
    );
  }

  const back = cursor?.back === true;
  const ascending = (filters.order === 'asc') !== back;
  const order = ascending ? 'ASC' : 'DESC';
  if (cursor) where.push(`(r.created_at,r.id)${ascending ? '>' : '<'}(${bind(cursor.at)}::timestamptz,${bind(cursor.id)}::bigint)`);
  const transactionSelect = await transactionSelectForCurrentSchema(false, true);
  const needsJob = filters.type === 'attention' || filters.type === 'failed' || filters.query.length > 0;
  // Limit before the optional joins that recover platform, MCP client and payment evidence.
  const rows = await query<RawTransactionRow & { cursor_at: string }>(
    `WITH matching_receipts AS MATERIALIZED (
      SELECT r.* FROM app_receipts r
      ${needsJob ? 'LEFT JOIN app_jobs j ON j.job_id = r.job_id' : ''}
      WHERE ${where.join(' AND ')} ${manualAdminCreditExclusionClause(excludeAdmin, 'r.')}
      ORDER BY r.created_at ${order}, r.id ${order} LIMIT ${bind(filters.limit + 1)}
    )
    ${transactionSelect} ORDER BY r.created_at ${order}, r.id ${order}`,
    values,
  );
  const page = rows.slice(0, filters.limit);
  if (back) page.reverse();
  const offset = cursor?.offset ?? (cursor ? filters.limit : 0);
  const extra = rows.length > filters.limit;
  const encode = (row: typeof rows[number] | undefined, previous: boolean) => row ?
    Buffer.from(JSON.stringify({
      at: row.cursor_at, id: String(row.receipt_id), scope, from, to, back: previous,
      offset: previous ? Math.max(0, offset - filters.limit) : offset + page.length,
    })).toString('base64url') : null;
  return {
    transactions: await hydrateTransactionRows(page),
    previousCursor: (back ? extra : cursor) ? encode(page[0], true) : null,
    nextCursor: (back || extra) ? encode(page.at(-1), false) : null,
    offset: back && !extra ? 0 : offset,
  };
}
export async function fetchTransactionReceipt(id: string) {
  if (!validId(id)) throw new TransactionHistoryInputError('Invalid receipt ID');
  const transactionSelect = await transactionSelectForCurrentSchema(true);
  const rows = await query<RawTransactionRow>(`${transactionSelect} WHERE r.id=$1::bigint`, [id]);
  return (await hydrateTransactionRows(rows))[0] ?? null;
}
