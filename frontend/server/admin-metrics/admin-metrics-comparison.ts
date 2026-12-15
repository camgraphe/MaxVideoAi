import { applicationJobSql } from '@/server/app-job-origin';
import { adminUsdReceiptSql, CREDIT_REVERSAL_SQL, RENDER_CHARGE_SQL } from '@/server/wallet-receipt-classification';
import { STRIPE_TOPUP_PAYMENT_JOIN } from '@/server/admin-transactions/payment-evidence';
import { isDatabaseConfigured, query } from '@/lib/db';
import { ensureBillingSchema } from '@/lib/schema';
import { ADMIN_TIME_ZONE } from '@/lib/admin/reporting-window';
import { WALLET_FUNDED_RECEIPT_SQL } from '@/lib/wallet-funding';
import { manualAdminCreditExclusionClause } from '@/server/admin-metrics/admin-topup-filter';
import { readAdminRegistrations, selectAdminRegistrations } from '@/server/admin-registrations';
import type { AdminMetricsComparison, MetricsRange } from '@/lib/admin/types';
import { buildSignupSeries } from './admin-registration-series';
import {
  buildMetricsBuckets,
  buildPreviousRange,
  coerceNumber,
  fillAmountSeries,
  fillDailySeries,
  mapAmountRows,
  mapCountRows,
  mapReceiptFlowRows,
  resolveRange,
  type AdminMetricsOptions,
  type CountRow,
  type ReceiptFlowRow,
} from './admin-metrics-helpers';

type ReportingPeriod = 'current' | 'previous';
type ActiveRow = Omit<CountRow, 'bucket'> & {
  period: ReportingPeriod;
  bucket: Date | string | null;
  week_index: number | null;
};
type ReceiptRow = Omit<ReceiptFlowRow, 'bucket'> & {
  period: ReportingPeriod;
  bucket: Date | string | null;
  payment_currency: string | null;
  payment_count: string;
  payment_cents: string;
  missing_payment_count: string;
  topup_count: string;
  topup_cents: string;
  credit_reversal_count: string;
  credit_reversal_cents: string;
  wallet_charge_cents: string;
  wallet_refund_cents: string;
  wallet_credit_reversal_cents: string;
};

const REPORTING_WINDOWS = `
  WITH reporting_windows(period, starts_at, ends_at) AS (
    VALUES ('current', $1::timestamptz, $2::timestamptz),
           ('previous', $4::timestamptz, $5::timestamptz)
  )
`;

export async function fetchAdminMetricsComparison(
  rangeParam?: string | null,
  options?: AdminMetricsOptions & { readOnly?: boolean; hourly?: boolean }
): Promise<AdminMetricsComparison> {
  const range = resolveRange(rangeParam, options?.customDays, options?.now);
  const previousRange = buildPreviousRange(range);
  const hourly = options?.hourly === true && range.days === 1;
  const excludedUserIds = (options?.excludeUserIds ?? []).map((userId) => userId.trim()).filter(Boolean);
  const [registrations, rows] = await Promise.all([
    options?.registrations ?? readAdminRegistrations(),
    isDatabaseConfigured()
      ? readComparisonRows(range, previousRange, excludedUserIds, options?.excludeManualAdminTopups === true, hourly, options?.readOnly === true)
      : null,
  ]);
  const [activeRows, receipts] = rows ?? [null, null];

  const buildSeries = (window: MetricsRange, period: ReportingPeriod): AdminMetricsComparison['current'] => {
    const buckets = buildMetricsBuckets(window, hourly);
    const accounts = registrations && selectAdminRegistrations(registrations, window, excludedUserIds);
    const activity = activeRows?.filter((row) => row.period === period);
    const activeDays = activity?.flatMap((row) => row.bucket === null ? [] : [{ bucket: row.bucket, count: row.count }]);
    const activeWeeks = new Map(activity?.map((row) => [row.week_index, coerceNumber(row.count)]));
    const weekCount = Math.ceil(window.days / 7);
    const wallet = receipts?.filter((row) => row.period === period);
    const receiptDays = wallet?.flatMap((row) => row.bucket === null ? [] : [{ ...row, bucket: row.bucket }]) ?? [];
    const { charges, refunds } = mapReceiptFlowRows(receiptDays);

    return {
      signupsDaily: buildSignupSeries(accounts, window, hourly),
      activeAccountsTotal: activity ? coerceNumber(activity.find((row) => row.bucket === null && row.week_index === null)?.count) : null,
      activeAccountsDaily: activeDays ? fillDailySeries(mapCountRows(activeDays), buckets) : [],
      activeAccountsByWeek: activity ? Array.from({ length: weekCount }, (_, index) => activeWeeks.get(weekCount - 1 - index) ?? 0) : [],
      topupsDaily: wallet ? fillAmountSeries(mapAmountRows(receiptDays.map((row) => ({
        bucket: row.bucket,
        count: row.topup_count,
        amount_cents: row.topup_cents,
      }))), buckets) : [],
      chargesDaily: wallet ? fillAmountSeries(charges, buckets) : [],
      creditReversalsDaily: wallet ? fillAmountSeries(mapAmountRows(receiptDays.map((row) => ({
        bucket: row.bucket,
        count: row.credit_reversal_count,
        amount_cents: row.credit_reversal_cents,
      }))), buckets) : [],
      refundsDaily: wallet ? fillAmountSeries(refunds, buckets) : [],
      walletFunding: wallet ? receiptDays.reduce((totals, row) => ({
        chargeCents: totals.chargeCents + coerceNumber(row.wallet_charge_cents),
        refundCents: totals.refundCents + coerceNumber(row.wallet_refund_cents),
        creditReversalCents: totals.creditReversalCents + coerceNumber(row.wallet_credit_reversal_cents),
      }), { chargeCents: 0, refundCents: 0, creditReversalCents: 0 }) : null,
      stripePayments: wallet?.flatMap((row) => row.bucket === null && row.payment_currency ? [{
        currency: row.payment_currency,
        count: coerceNumber(row.payment_count),
        amountCents: coerceNumber(row.payment_cents),
      }] : []).sort((a, b) => a.currency.localeCompare(b.currency)) ?? [],
      stripePaymentsMissingAmount: receiptDays.reduce((count, row) => count + coerceNumber(row.missing_payment_count), 0),
    };
  };
  return {
    range,
    previousRange,
    registrationsAvailable: registrations !== null,
    walletAvailable: receipts !== null,
    current: buildSeries(range, 'current'),
    previous: buildSeries(previousRange, 'previous'),
  };
}

async function readComparisonRows(
  range: MetricsRange,
  previous: MetricsRange,
  excludedUserIds: string[],
  excludeManualTopups: boolean,
  hourly: boolean,
  readOnly: boolean
) {
  try {
    if (!readOnly) await ensureBillingSchema();
  } catch {
    return [null, null] as const;
  }
  const params = [range.from, range.to, excludedUserIds, previous.from, previous.to];
  // Align rolling 24-hour intervals with the exact cutoff, including minutes and DST changes.
  const bucket = hourly ? "date_bin(interval '1 hour', created_at, w.starts_at)" : range.label === '24h' ? 'w.ends_at' : `date_trunc('day', created_at, '${ADMIN_TIME_ZONE}')`;
  const excludeManualTopupsClause = manualAdminCreditExclusionClause(excludeManualTopups);

  return Promise.all([
    readMetricRows<ActiveRow>('activity', `
      ${REPORTING_WINDOWS}, completed_jobs AS (
        SELECT w.period, ${bucket} AS bucket, j.user_id,
          ((w.starts_at AT TIME ZONE '${ADMIN_TIME_ZONE}')::date + ($6::int - 1)
            - (j.created_at AT TIME ZONE '${ADMIN_TIME_ZONE}')::date) / 7 AS week_index
        FROM reporting_windows w
        JOIN app_jobs j ON j.created_at >= w.starts_at AND j.created_at < w.ends_at
        WHERE j.status = 'completed' AND j.user_id IS NOT NULL AND j.user_id <> ALL($3::text[])
          AND ${applicationJobSql('j')}
      )
      SELECT period, bucket, week_index, COUNT(DISTINCT user_id)::bigint AS count
      FROM completed_jobs
      GROUP BY GROUPING SETS ((period, bucket), (period, week_index), (period))
    `, [...params, range.days]),
    readMetricRows<ReceiptRow>('wallet', `
      ${REPORTING_WINDOWS}, scoped_receipts AS (
        SELECT w.period, ${bucket} AS bucket, r.type, r.amount_cents, r.metadata,
          ${WALLET_FUNDED_RECEIPT_SQL} AS wallet_funded,
          stripe_payment.recorded AS stripe_topup,
          stripe_payment.amount_cents AS paid_cents,
          stripe_payment.currency AS payment_currency
        FROM reporting_windows w
        JOIN app_receipts r ON r.created_at >= w.starts_at AND r.created_at < w.ends_at
        ${STRIPE_TOPUP_PAYMENT_JOIN}
        WHERE type IN ('topup', 'charge', 'refund') ${excludeManualTopupsClause}
          AND ${adminUsdReceiptSql('r')}
          AND (user_id IS NULL OR user_id <> ALL($3::text[]))
      )
      SELECT period, bucket, payment_currency,
        COUNT(*) FILTER (WHERE payment_currency IS NOT NULL)::bigint AS payment_count,
        COALESCE(SUM(paid_cents), 0)::bigint AS payment_cents,
        COUNT(*) FILTER (WHERE stripe_topup AND payment_currency IS NULL)::bigint AS missing_payment_count,
        COUNT(*) FILTER (WHERE type = 'topup')::bigint AS topup_count,
        COALESCE(SUM(amount_cents) FILTER (WHERE type = 'topup'), 0)::bigint AS topup_cents,
        COUNT(*) FILTER (WHERE ${RENDER_CHARGE_SQL})::bigint AS charge_count,
        COALESCE(SUM(amount_cents) FILTER (WHERE ${RENDER_CHARGE_SQL}), 0)::bigint AS charge_cents,
        COUNT(*) FILTER (WHERE type = 'charge' AND ${CREDIT_REVERSAL_SQL})::bigint AS credit_reversal_count,
        COALESCE(SUM(amount_cents) FILTER (WHERE type = 'charge' AND ${CREDIT_REVERSAL_SQL}), 0)::bigint AS credit_reversal_cents,
        COUNT(*) FILTER (WHERE type = 'refund')::bigint AS refund_count,
        COALESCE(SUM(amount_cents) FILTER (WHERE type = 'refund'), 0)::bigint AS refund_cents,
        COALESCE(SUM(amount_cents) FILTER (WHERE wallet_funded AND ${RENDER_CHARGE_SQL}), 0)::bigint AS wallet_charge_cents,
        COALESCE(SUM(amount_cents) FILTER (WHERE wallet_funded AND type = 'refund'), 0)::bigint AS wallet_refund_cents,
        COALESCE(SUM(amount_cents) FILTER (WHERE wallet_funded AND type = 'charge' AND ${CREDIT_REVERSAL_SQL}), 0)::bigint AS wallet_credit_reversal_cents
      FROM scoped_receipts
      GROUP BY GROUPING SETS ((period, bucket), (period, payment_currency))
    `, params),
  ]);
}

async function readMetricRows<T>(source: string, sql: string, params: ReadonlyArray<unknown>): Promise<T[] | null> {
  try {
    return await query<T>(sql, params);
  } catch (error) {
    console.warn('[admin-metrics] query failed', {
      source,
      error: error instanceof Error ? error.message : error,
    });
    return null;
  }
}
