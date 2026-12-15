import { adminCalendarDayStart, adminCalendarMonthStart, adminMonthlyReportingWindow } from '@/lib/admin/reporting-window';
import type { FunnelMetrics, MetricsRange } from '@/lib/admin/types';
import { selectAdminRegistrations, type AdminAuthAccount } from '@/server/admin-registrations';
import { buildMetricsBuckets, safeQuery } from './admin-metrics-helpers';
import { manualAdminCreditExclusionClause } from './admin-topup-filter';

const CONVERSION_DAYS = 30;

export function buildSignupSeries(accounts: readonly AdminAuthAccount[] | null, range: MetricsRange, hourly = false) {
  if (!accounts) return [];
  if (hourly && range.days === 1) {
    const start = Date.parse(range.from);
    const points = buildMetricsBuckets(range, true).map(date => ({ date, value: 0 }));
    for (const account of accounts) {
      const point = points[Math.floor((Date.parse(account.created_at) - start) / 3_600_000)];
      if (point) point.value++;
    }
    return points;
  }
  if (range.label === '24h') return [{ date: range.to, value: accounts.length }];
  const counts = countRegistrations(accounts, adminCalendarDayStart);
  return buildMetricsBuckets(range).map((date) => ({ date, value: counts.get(date) ?? 0 }));
}

export function buildMonthlySignupSeries(accounts: readonly AdminAuthAccount[] | null, to: string) {
  if (!accounts) return [];
  const counts = countRegistrations(selectAdminRegistrations(accounts, adminMonthlyReportingWindow(to), []), adminCalendarMonthStart);
  return Array.from(counts, ([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date));
}

function countRegistrations(accounts: readonly AdminAuthAccount[], startOfBucket: (date: Date) => Date) {
  const counts = new Map<string, number>();
  for (const account of accounts) {
    const bucket = startOfBucket(new Date(account.created_at)).toISOString();
    counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
  }
  return counts;
}

export async function readSignupConversion(
  accounts: readonly AdminAuthAccount[],
  to: string,
  excludeManualTopups: boolean
): Promise<Pick<FunnelMetrics, 'signupCohort' | 'signupToTopUpConversion' | 'avgTimeSignupToFirstTopUpDays'> | null> {
  const matureBefore = Date.parse(to) - CONVERSION_DAYS * 86_400_000;
  const inProgress = accounts.some((account) => Date.parse(account.created_at) > matureBefore);
  const excludeManualTopupsClause = manualAdminCreditExclusionClause(excludeManualTopups);
  const [result] = await safeQuery<{ topups: string; avg_days: string | null }>(
    `WITH cohort AS (
       SELECT * FROM unnest($1::text[], $2::timestamptz[]) AS account(user_id, registered_at)
     )
     SELECT COUNT(first_topup_at)::text AS topups,
            AVG(EXTRACT(EPOCH FROM (first_topup_at - registered_at)) / 86400) AS avg_days
     FROM cohort c
     CROSS JOIN LATERAL (
       SELECT MIN(created_at) AS first_topup_at
       FROM app_receipts
       WHERE type = 'topup' ${excludeManualTopupsClause}
         AND user_id = c.user_id AND amount_cents > 0
         AND created_at >= c.registered_at AND created_at < $3::timestamptz
         AND created_at < c.registered_at + $4::integer * INTERVAL '24 hours'
     ) first_topup`,
    [accounts.map((account) => account.id), accounts.map((account) => account.created_at), to, CONVERSION_DAYS]
  );
  if (!result) return null;
  const topups = Number(result.topups);
  return {
    signupCohort: { registrations: accounts.length, topups, days: CONVERSION_DAYS, inProgress },
    signupToTopUpConversion: accounts.length ? topups / accounts.length : null,
    avgTimeSignupToFirstTopUpDays: result.avg_days === null ? null : Number(result.avg_days),
  };
}
