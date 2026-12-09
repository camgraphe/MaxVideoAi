import { applicationJobSql } from '@/server/app-job-origin';
import { CREDIT_REVERSAL_SQL, RENDER_CHARGE_SQL } from '@/server/wallet-receipt-classification';
import { isDatabaseConfigured } from '@/lib/db';
import { ensureBillingSchema } from '@/lib/schema';
import { manualAdminCreditExclusionClause } from '@/server/admin-metrics/admin-topup-filter';
import { readAdminRegistrations, selectAdminRegistrations } from '@/server/admin-registrations';
import type { AdminMetricsComparison, MetricsRange } from '@/lib/admin/types';
import { buildSignupSeries } from './admin-registration-series';
import {
  buildMetricsBuckets,
  buildPreviousRange,
  fillAmountSeries,
  fillDailySeries,
  mapAmountRows,
  mapCountRows,
  mapReceiptFlowRows,
  METRICS_WINDOW_SQL,
  metricsSeriesWindow,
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
  const currentRange = resolveRange(rangeParam, options?.customDays, options?.now);
  const previousRange = buildPreviousRange(currentRange);
  const excludedUserIds = (options?.excludeUserIds ?? []).map((userId) => userId.trim()).filter(Boolean);
  const databaseRows = isDatabaseConfigured()
    ? readComparisonRows(
      metricsSeriesWindow(currentRange, excludedUserIds, previousRange),
      options?.excludeManualAdminTopups === true
    )
    : null;
  const [registrations, rows] = await Promise.all([
    options?.registrations ?? readAdminRegistrations(),
    databaseRows,
  ]);
  const [activeRows, topupRows, receiptRows] = rows ?? [[], [], []];

  const active = mapCountRows(activeRows);
  const topups = mapAmountRows(topupRows);
  const { charges, refunds } = mapReceiptFlowRows(receiptRows);
  const creditReversals = mapAmountRows(receiptRows.map((row) => ({
    bucket: row.bucket,
    count: row.credit_reversal_count,
    amount_cents: row.credit_reversal_cents,
  })));
  const buildSeries = (range: MetricsRange): DailyComparisonSeries => {
    const buckets = buildMetricsBuckets(range);
    const accounts = registrations && selectAdminRegistrations(registrations, range, excludedUserIds);
    return {
      signupsDaily: buildSignupSeries(accounts, range),
      activeAccountsDaily: fillDailySeries(active, buckets),
      topupsDaily: fillAmountSeries(topups, buckets),
      chargesDaily: fillAmountSeries(charges, buckets),
      creditReversalsDaily: fillAmountSeries(creditReversals, buckets),
      refundsDaily: fillAmountSeries(refunds, buckets),
    };
  };
  return {
    range: currentRange,
    registrationsAvailable: registrations !== null,
    current: buildSeries(currentRange),
    previous: buildSeries(previousRange),
  };
}

async function readComparisonRows(
  { bucket, params }: ReturnType<typeof metricsSeriesWindow>,
  excludeManualTopups: boolean
) {
  await ensureBillingSchema();
  const excludeManualTopupsClause = manualAdminCreditExclusionClause(excludeManualTopups);

  return Promise.all([
    safeQuery<CountRow>(
      `
        SELECT ${bucket} AS bucket, COUNT(DISTINCT user_id)::bigint AS count
        FROM app_jobs
        WHERE ${applicationJobSql('app_jobs')} AND ${METRICS_WINDOW_SQL}
          AND status = 'completed'
          AND user_id IS NOT NULL
          AND user_id <> ALL($3::text[])
        GROUP BY bucket
        ORDER BY bucket ASC
      `,
      params
    ),
    safeQuery<AmountRow>(
      `
        SELECT
          ${bucket} AS bucket,
          COUNT(*)::bigint AS count,
          COALESCE(SUM(amount_cents), 0)::bigint AS amount_cents
        FROM app_receipts
        WHERE type = 'topup' ${excludeManualTopupsClause}
          AND ${METRICS_WINDOW_SQL}
          AND (user_id IS NULL OR user_id <> ALL($3::text[]))
        GROUP BY bucket
        ORDER BY bucket ASC
      `,
      params
    ),
    safeQuery<ComparisonReceiptFlowRow>(
      `
        SELECT
          ${bucket} AS bucket,
          COUNT(*) FILTER (WHERE ${RENDER_CHARGE_SQL})::bigint AS charge_count,
          COALESCE(SUM(amount_cents) FILTER (WHERE ${RENDER_CHARGE_SQL}), 0)::bigint AS charge_cents,
          COUNT(*) FILTER (WHERE type = 'charge' AND ${CREDIT_REVERSAL_SQL})::bigint AS credit_reversal_count,
          COALESCE(SUM(amount_cents) FILTER (WHERE type = 'charge' AND ${CREDIT_REVERSAL_SQL}), 0)::bigint AS credit_reversal_cents,
          COUNT(*) FILTER (WHERE type = 'refund')::bigint AS refund_count,
          COALESCE(SUM(amount_cents) FILTER (WHERE type = 'refund'), 0)::bigint AS refund_cents
        FROM app_receipts
        WHERE type IN ('charge', 'refund')
          AND ${METRICS_WINDOW_SQL}
          AND (user_id IS NULL OR user_id <> ALL($3::text[]))
        GROUP BY bucket
        ORDER BY bucket ASC
      `,
      params
    ),
  ]);
}
