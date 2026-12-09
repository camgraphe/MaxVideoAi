import type { AdminTransactionRecord } from '@/server/admin-transactions/types';
import { parseAdminReportingInstant } from './registration-reporting';
import { resolveExcludeAdminParam } from './exclusions';

export class TransactionHistoryInputError extends Error {}
export type TransactionFilter = 'all' | 'attention' | AdminTransactionRecord['type'];
export type TransactionPeriod = 'today' | '24h' | 'all' | 'report';
type TransactionReportWindow = { from: string; to: string; excludeAdmin: boolean; walletOnly?: boolean };
export type TransactionHistoryQuery = {
  query: string;
  type: TransactionFilter;
  period: TransactionPeriod;
  cursor?: string;
  limit: number;
  report?: TransactionReportWindow;
};
export type TransactionHistoryPage = { transactions: AdminTransactionRecord[]; nextCursor: string | null };
export function parseTransactionHistoryParams(params: URLSearchParams): TransactionHistoryQuery {
  const type = params.get('type') ?? 'all';
  const period = params.get('period') ?? 'all';
  if (
    !['all', 'attention', 'charge', 'topup', 'refund', 'discount', 'tax'].includes(type) ||
    !['today', '24h', 'all', 'report'].includes(period)
  )
    throw new TransactionHistoryInputError('Invalid transaction filter');
  const query = (params.get('q') ?? '').trim();
  if (query.length > 200) throw new TransactionHistoryInputError('Search is too long');
  const limit = Number(params.get('limit') ?? 50);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new TransactionHistoryInputError('Invalid page size');
  let report: TransactionReportWindow | undefined;
  if (period === 'report') {
    const from = parseAdminReportingInstant(params.get('from'));
    const to = parseAdminReportingInstant(params.get('to'));
    // A 90-day Insights period can include a 25-hour Madrid calendar day.
    if (!from || !to || from > to || to.getTime() - from.getTime() > 91 * 86_400_000) {
      throw new TransactionHistoryInputError('Invalid report period');
    }
    report = {
      from: from.toISOString(),
      to: to.toISOString(),
      excludeAdmin: resolveExcludeAdminParam(params.get('excludeAdmin') ?? undefined),
      ...(params.get('funding') === 'wallet' ? { walletOnly: true } : {}),
    };
  }
  return {
    query,
    type: type as TransactionFilter,
    period: period as TransactionPeriod,
    limit,
    cursor: params.get('cursor') || undefined,
    ...(report ? { report } : {}),
  };
}
export function transactionHistoryParams(query: TransactionHistoryQuery) {
  const params = new URLSearchParams({
    q: query.query,
    type: query.type,
    period: query.period,
    limit: String(query.limit),
  });
  if (query.cursor) params.set('cursor', query.cursor);
  if (query.period === 'report' && query.report) {
    params.set('from', query.report.from);
    params.set('to', query.report.to);
    params.set('excludeAdmin', query.report.excludeAdmin ? '1' : '0');
    if (query.report.walletOnly) params.set('funding', 'wallet');
  }
  return params;
}

export function buildAdminWalletReportHref(
  window: { from: string; to: string },
  excludeAdmin: boolean,
  type: TransactionFilter = 'all',
) {
  const params = transactionHistoryParams({
    query: '',
    type,
    limit: 50,
    period: 'report',
    report: { from: window.from, to: window.to, excludeAdmin, walletOnly: true },
  });
  return `/admin/transactions?${params}`;
}
