import { query } from '@/lib/db';
import { ADMIN_TIME_ZONE, adminCalendarDayStart, adminReportingWindow } from '@/lib/admin/reporting-window';
import type { AdminAuthAccount } from '@/server/admin-registrations';
import type {
  AdminMetrics,
  AmountSeriesPoint,
  EngineUsage,
  MetricsRange,
  MetricsRangeLabel,
  TimeSeriesPoint,
} from '@/lib/admin/types';

export type AdminMetricsOptions = {
  excludeUserIds?: string[];
  excludeManualAdminTopups?: boolean;
  customDays?: number;
  now?: Date;
  registrations?: Promise<readonly AdminAuthAccount[] | null>;
};

export type CountRow = {
  bucket: Date | string;
  count: number | string | null;
};

export type AmountRow = CountRow & {
  amount_cents: number | string | null;
};

export type ReceiptFlowRow = {
  bucket: Date | string;
  charge_count: number | string | null;
  charge_cents: number | string | null;
  refund_count: number | string | null;
  refund_cents: number | string | null;
};

export type ReceiptFlowSummaryRow = {
  charge_cents: number | string | null;
  refund_cents: number | string | null;
};

export type SummaryRow = {
  total: number | string | null;
};

export type EngineAggRow = {
  engine_id: string | null;
  engine_label: string | null;
  render_count: number | string | null;
  user_count: number | string | null;
  amount_cents: number | string | null;
};

export type FunnelRow = {
  total_topup_users: number | string | null;
  converted_within_30d: number | string | null;
  missed_activation_within_30d: number | string;
  avg_days: number | string | null;
};

export type BehaviorRow = {
  avg_renders: number | string | null;
  median_renders: number | string | null;
};

export type ReturningRow = {
  returning_count: number | string | null;
};

export type CountValueRow = {
  count: number | string | null;
};

export type WhaleRow = {
  user_id: string;
  lifetime_topup_cents: number | string | null;
  lifetime_charge_cents: number | string | null;
  render_count: number | string | null;
  first_seen_at: Date | string | null;
  last_active_at: Date | string | null;
};

export type HealthRow = {
  failed_count: number | string | null;
  total_count: number | string | null;
};

export type FailedEngineRow = {
  engine_id: string | null;
  engine_label: string | null;
  failed_count: number | string | null;
  total_count: number | string | null;
};

const RANGE_DAYS: Record<Exclude<MetricsRangeLabel, 'custom'>, number> = {
  today: 1,
  '24h': 1,
  '7d': 7,
  '30d': 30,
  '90d': 90,
};

export const HEALTH_WINDOW_HOURS = 24;
export const PENDING_STALE_MINUTES = 15;
export const ENGINE_USAGE_WINDOW_DAYS = 30;
export const METRIC_RANGE_OPTIONS: MetricsRangeLabel[] = ['24h', '7d', '30d', '90d'];
export const DEFAULT_METRIC_RANGE: MetricsRangeLabel = '30d';

export function unresolvedFailedCondition(alias: string): string {
  return `(
    LOWER(COALESCE(${alias}.status, '')) IN ('failed', 'error', 'errored', 'cancelled', 'canceled', 'aborted')
    AND COALESCE(${alias}.payment_status, '') NOT ILIKE '%refunded%'
    AND NOT EXISTS (
      SELECT 1
      FROM app_receipts refund_receipts
      WHERE refund_receipts.job_id = ${alias}.job_id
        AND refund_receipts.type = 'refund'
    )
  )`;
}

export function refundedFailedCondition(alias: string): string {
  return `(
    LOWER(COALESCE(${alias}.status, '')) IN ('failed', 'error', 'errored', 'cancelled', 'canceled', 'aborted')
    AND (
      COALESCE(${alias}.payment_status, '') ILIKE '%refunded%'
      OR EXISTS (
        SELECT 1
        FROM app_receipts refund_receipts
        WHERE refund_receipts.job_id = ${alias}.job_id
          AND refund_receipts.type = 'refund'
      )
    )
  )`;
}

export function completedCondition(alias: string): string {
  return `LOWER(COALESCE(${alias}.status, '')) IN ('completed', 'success', 'succeeded', 'finished')`;
}

export function normalizeMetricsRange(candidate?: string | null): MetricsRangeLabel {
  if (!candidate) {
    return DEFAULT_METRIC_RANGE;
  }
  const normalized = candidate.trim().toLowerCase();
  if (normalized === 'today') return 'today';
  if (normalized === 'custom') {
    return 'custom';
  }
  if (normalized === '24h' || normalized.startsWith('24') || normalized === '1d') {
    return '24h';
  }
  if (normalized.startsWith('7')) {
    return '7d';
  }
  if (normalized.startsWith('9')) {
    return '90d';
  }
  if (normalized.startsWith('30')) {
    return '30d';
  }
  return DEFAULT_METRIC_RANGE;
}

export function resolveRange(candidate?: string | null, customDays?: number, now = new Date()): MetricsRange {
  const label = normalizeMetricsRange(candidate);
  const validCustomDays = typeof customDays === 'number' && Number.isInteger(customDays) && customDays >= 2 && customDays <= 90;
  const days = label === 'custom' ? (validCustomDays ? customDays : 30) : RANGE_DAYS[label];
  return buildRange(days, label, now);
}

export function buildRange(days: number, label: MetricsRangeLabel, now = new Date()): MetricsRange {
  const from = label === '24h'
    ? adminReportingWindow('24h', now).from
    : adminCalendarDayStart(now, 1 - days).toISOString();
  return { label, days, from, to: now.toISOString() };
}

export function buildPreviousRange(range: MetricsRange): MetricsRange {
  const currentStart = new Date(range.from);
  if (range.label === '24h') return buildRange(range.days, range.label, currentStart);

  const currentEnd = new Date(range.to);
  const elapsedOnLastDay = currentEnd.getTime() - adminCalendarDayStart(currentEnd).getTime();
  const previousLastDay = adminCalendarDayStart(currentStart, -1);
  return {
    ...range,
    from: adminCalendarDayStart(currentStart, -range.days).toISOString(),
    to: new Date(Math.min(previousLastDay.getTime() + elapsedOnLastDay, currentStart.getTime())).toISOString(),
  };
}

export const METRICS_WINDOW_SQL = 'created_at >= $1::timestamptz AND created_at < $2::timestamptz';

export function metricsSeriesWindow(range: MetricsRange, excludedUserIds: string[]) {
  const params = [range.from, range.to, excludedUserIds];
  if (range.label !== '24h') {
    return { params, bucket: `date_trunc('day', created_at, '${ADMIN_TIME_ZONE}')` };
  }
  // Use the window end as its bucket key so accounts are counted once across midnight.
  return { params, bucket: '$2::timestamptz' };
}

export function buildMetricsBuckets(range: MetricsRange, hourly = false): string[] {
  if (hourly && range.days === 1) {
    const start = Date.parse(range.from);
    const length = Math.ceil((Date.parse(range.to) - start) / 3_600_000);
    return Array.from({ length }, (_, i) => new Date(start + i * 3_600_000).toISOString());
  }
  if (range.label === '24h') return [range.to];
  const start = new Date(range.from);
  return Array.from({ length: range.days }, (_, index) => adminCalendarDayStart(start, index).toISOString());
}

export function toISO(value: Date | string): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return new Date(value).toISOString();
}

export function coerceNumber(value: number | string | null | undefined): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export async function safeQuery<T>(sql: string, params?: ReadonlyArray<unknown>): Promise<T[]> {
  try {
    return await query<T>(sql, params);
  } catch (error) {
    console.warn('[admin-metrics] query failed', {
      sql,
      error: error instanceof Error ? error.message : error,
    });
    return [];
  }
}

export function mapCountRows(rows: CountRow[]): TimeSeriesPoint[] {
  return rows
    .map((row) => ({
      date: toISO(row.bucket),
      value: coerceNumber(row.count),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function mapAmountRows(rows: AmountRow[]): AmountSeriesPoint[] {
  return rows
    .map((row) => ({
      date: toISO(row.bucket),
      count: coerceNumber(row.count),
      amountCents: coerceNumber(row.amount_cents),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function mapReceiptFlowRows(rows: ReceiptFlowRow[]): {
  charges: AmountSeriesPoint[];
  refunds: AmountSeriesPoint[];
} {
  return {
    charges: rows
      .map((row) => ({
        date: toISO(row.bucket),
        count: coerceNumber(row.charge_count),
        amountCents: coerceNumber(row.charge_cents),
      }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    refunds: rows
      .map((row) => ({
        date: toISO(row.bucket),
        count: coerceNumber(row.refund_count),
        amountCents: coerceNumber(row.refund_cents),
      }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  };
}

export function fillDailySeries(points: TimeSeriesPoint[], buckets: string[]): TimeSeriesPoint[] {
  const byDate = new Map(points.map((point) => [point.date, point.value]));
  return buckets.map((date) => ({ date, value: byDate.get(date) ?? 0 }));
}

export function fillAmountSeries(points: AmountSeriesPoint[], buckets: string[]): AmountSeriesPoint[] {
  const byDate = new Map(points.map((point) => [point.date, point]));
  return buckets.map((date) => byDate.get(date) ?? { date, count: 0, amountCents: 0 });
}

export function buildEmptyMetrics(range: MetricsRange): AdminMetrics {
  const buckets = buildMetricsBuckets(range);
  return {
    totals: {
      totalAccounts: null,
      payingAccounts: 0,
      activeAccounts30d: 0,
      allTimeTopUpsUsd: 0,
      allTimeRenderChargesUsd: 0,
      allTimeRefundsUsd: 0,
      allTimeNetRenderSpendUsd: 0,
    },
    range,
    timeseries: {
      signupsDaily: [],
      activeAccountsDaily: fillDailySeries([], buckets),
      topupsDaily: fillAmountSeries([], buckets),
      chargesDaily: fillAmountSeries([], buckets),
      refundsDaily: fillAmountSeries([], buckets),
    },
    monthly: {
      signupsMonthly: [],
      topupsMonthly: [],
      chargesMonthly: [],
      refundsMonthly: [],
    },
    engines: [],
    funnels: {
      signupCohort: null,
      signupToTopUpConversion: null,
      totalTopupUsers: 0,
      topUpToRenderConversion30d: 0,
      convertedWithin30dUsers: 0,
      missedActivationWithin30dUsers: null,
      avgTimeSignupToFirstTopUpDays: null,
      avgTimeTopUpToFirstRenderDays: null,
    },
    behavior: {
      avgRendersPerPayingUser30d: 0,
      medianRendersPerPayingUser30d: 0,
      returningUsers7d: 0,
      whalesTop10: [],
    },
    health: {
      available: false,
      failedRenders30d: 0,
      failedRendersRate30d: 0,
      failedByEngine30d: [],
    },
  };
}

export function mapEngineUsage(rows: EngineAggRow[]): EngineUsage[] {
  const renderTotal = rows.reduce((sum, row) => sum + coerceNumber(row.render_count), 0);
  const revenueTotalCents = rows.reduce((sum, row) => sum + coerceNumber(row.amount_cents), 0);

  return rows.map((row) => {
    const renderCount = coerceNumber(row.render_count);
    const distinctUsers = coerceNumber(row.user_count);
    const amountCents = coerceNumber(row.amount_cents);
    const amountUsd = amountCents / 100;
    const engineId = row.engine_id ?? 'unknown';
    const engineLabel = row.engine_label ?? engineId;
    return {
      engineId,
      engineLabel,
      rendersCount30d: renderCount,
      rendersAmount30dUsd: amountUsd,
      distinctUsers30d: distinctUsers,
      shareOfTotalRenders30d: renderTotal ? renderCount / renderTotal : 0,
      shareOfTotalRevenue30d: revenueTotalCents ? amountCents / revenueTotalCents : 0,
      avgSpendPerUser30d: distinctUsers ? amountUsd / distinctUsers : 0,
    };
  });
}
