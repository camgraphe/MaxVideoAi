import { UNRESTRICTED_RECEIPT_CENTS_SQL } from '@/lib/wallet-funding';
import { applicationJobSql } from '@/server/app-job-origin';
import { CREDIT_REVERSAL_SQL, RENDER_CHARGE_SQL } from '@/server/wallet-receipt-classification';
import { isDatabaseConfigured } from '@/lib/db';
import { ensureBillingSchema } from '@/lib/schema';
import { manualAdminCreditExclusionClause } from '@/server/admin-metrics/admin-topup-filter';
import type { AdminMetricsComparison, AmountSeriesPoint } from '@/lib/admin/types';
import {
  buildRange,
  fillAmountSeries,
  fillDailySeries,
  mapAmountRows,
  mapCountRows,
  mapReceiptFlowRows,
  resolveRange,
  safeQuery,
  type AdminMetricsOptions,
  type AmountRow,
  type CountRow,
  type ReceiptFlowRow,
} from '@/server/admin-metrics/admin-metrics-helpers';

type DailyComparisonSeries = AdminMetricsComparison['current'];
type ComparisonReceiptFlowRow = ReceiptFlowRow & {
  credit_reversal_count: number | string | null;
  credit_reversal_cents: number | string | null;
};

export async function fetchAdminMetricsComparison(
  rangeParam?: string | null,
  options?: AdminMetricsOptions
): Promise<AdminMetricsComparison> {
  const currentRange = resolveRange(rangeParam, options?.customDays);
  const doubledRange = buildRange(currentRange.days * 2, currentRange.label);
  const excludedUserIds = (options?.excludeUserIds ?? []).map((userId) => userId.trim()).filter(Boolean);
  const hasExcludedUsers = excludedUserIds.length > 0;
  const exclusionParams = hasExcludedUsers ? [excludedUserIds] : undefined;
  const excludeManualTopupsClause = manualAdminCreditExclusionClause(options?.excludeManualAdminTopups === true);
  const excludeUserIdClause = (column: string, clauseOptions?: { allowNulls?: boolean }) => {
    if (!hasExcludedUsers) return '';
    if (clauseOptions?.allowNulls) {
      return `AND (${column} IS NULL OR ${column} <> ALL($1::text[]))`;
    }
    return `AND ${column} <> ALL($1::text[])`;
  };

  if (!isDatabaseConfigured()) {
    const emptySeries: DailyComparisonSeries = {
      signupsDaily: fillDailySeries([], currentRange),
      activeAccountsDaily: fillDailySeries([], currentRange),
      topupsDaily: fillAmountSeries([], currentRange),
      chargesDaily: fillAmountSeries([], currentRange),
      creditReversalsDaily: fillAmountSeries([], currentRange),
      refundsDaily: fillAmountSeries([], currentRange),
    };
    return {
      range: currentRange,
      current: emptySeries,
      previous: emptySeries,
    };
  }

  await ensureBillingSchema();

  const [signupDailyRows, activeDailyRows, topupDailyRows, receiptFlowDailyRows] = await Promise.all([
    safeQuery<CountRow>(
      `
        SELECT date_trunc('day', created_at) AS bucket, COUNT(*)::bigint AS count
        FROM profiles
        WHERE synced_from_supabase
          ${excludeUserIdClause('id::text')}
          AND created_at >= NOW() - INTERVAL '${doubledRange.days} days'
        GROUP BY bucket
        ORDER BY bucket ASC
      `,
      exclusionParams
    ),
    safeQuery<CountRow>(
      `
        SELECT date_trunc('day', created_at) AS bucket, COUNT(DISTINCT user_id)::bigint AS count
        FROM app_jobs
        WHERE ${applicationJobSql('app_jobs')} AND created_at >= NOW() - INTERVAL '${doubledRange.days} days'
          AND status = 'completed'
          AND user_id IS NOT NULL
          ${excludeUserIdClause('user_id')}
        GROUP BY bucket
        ORDER BY bucket ASC
      `,
      exclusionParams
    ),
    safeQuery<AmountRow>(
      `
        SELECT
          date_trunc('day', created_at) AS bucket,
          COUNT(*)::bigint AS count,
          COALESCE(SUM(amount_cents), 0)::bigint AS amount_cents
        FROM app_receipts
        WHERE type = 'topup' ${excludeManualTopupsClause}
          AND created_at >= NOW() - INTERVAL '${doubledRange.days} days'
          ${excludeUserIdClause('user_id', { allowNulls: true })}
        GROUP BY bucket
        ORDER BY bucket ASC
      `,
      exclusionParams
    ),
    safeQuery<ComparisonReceiptFlowRow>(
      `
        SELECT
          date_trunc('day', created_at) AS bucket,
          COUNT(*) FILTER (WHERE ${RENDER_CHARGE_SQL})::bigint AS charge_count,
          COALESCE(SUM(${UNRESTRICTED_RECEIPT_CENTS_SQL}) FILTER (WHERE ${RENDER_CHARGE_SQL}), 0)::bigint AS charge_cents,
          COUNT(*) FILTER (WHERE type = 'charge' AND ${CREDIT_REVERSAL_SQL})::bigint AS credit_reversal_count,
          COALESCE(SUM(amount_cents) FILTER (WHERE type = 'charge' AND ${CREDIT_REVERSAL_SQL}), 0)::bigint AS credit_reversal_cents,
          COUNT(*) FILTER (WHERE type = 'refund')::bigint AS refund_count,
          COALESCE(SUM(${UNRESTRICTED_RECEIPT_CENTS_SQL}) FILTER (WHERE type = 'refund'), 0)::bigint AS refund_cents
        FROM app_receipts
        WHERE type IN ('charge', 'refund')
          AND created_at >= NOW() - INTERVAL '${doubledRange.days} days'
          ${excludeUserIdClause('user_id', { allowNulls: true })}
        GROUP BY bucket
        ORDER BY bucket ASC
      `,
      exclusionParams
    ),
  ]);

  const splitCountSeries = (rows: CountRow[]) => {
    const filled = fillDailySeries(mapCountRows(rows), doubledRange);
    return {
      previous: filled.slice(0, currentRange.days),
      current: filled.slice(-currentRange.days),
    };
  };

  const splitAmountPoints = (points: AmountSeriesPoint[]) => {
    const filled = fillAmountSeries(points, doubledRange);
    return {
      previous: filled.slice(0, currentRange.days),
      current: filled.slice(-currentRange.days),
    };
  };
  const splitAmountSeries = (rows: AmountRow[]) => splitAmountPoints(mapAmountRows(rows));

  const signupSeries = splitCountSeries(signupDailyRows);
  const activeSeries = splitCountSeries(activeDailyRows);
  const topupSeries = splitAmountSeries(topupDailyRows);
  const receiptFlow = mapReceiptFlowRows(receiptFlowDailyRows);
  const chargeSeries = splitAmountPoints(receiptFlow.charges);
  const creditReversalSeries = splitAmountSeries(receiptFlowDailyRows.map((row) => ({
    bucket: row.bucket,
    count: row.credit_reversal_count,
    amount_cents: row.credit_reversal_cents,
  })));
  const refundSeries = splitAmountPoints(receiptFlow.refunds);

  return {
    range: currentRange,
    current: {
      signupsDaily: signupSeries.current,
      activeAccountsDaily: activeSeries.current,
      topupsDaily: topupSeries.current,
      chargesDaily: chargeSeries.current,
      creditReversalsDaily: creditReversalSeries.current,
      refundsDaily: refundSeries.current,
    },
    previous: {
      signupsDaily: signupSeries.previous,
      activeAccountsDaily: activeSeries.previous,
      topupsDaily: topupSeries.previous,
      chargesDaily: chargeSeries.previous,
      creditReversalsDaily: creditReversalSeries.previous,
      refundsDaily: refundSeries.previous,
    },
  };
}
