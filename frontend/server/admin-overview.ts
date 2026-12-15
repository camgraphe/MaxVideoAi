import { readOverviewActivity } from './admin-overview-activity';
import { boundedRead } from './admin-overview-read';
import { readAdminRegistrations, readRegistrationProfiles, selectAdminRegistrations, summarizeAdminRegistrations } from '@/server/admin-registrations';
import { ADMIN_TIME_ZONE } from '@/lib/admin/reporting-window';
import { ADMIN_EXCLUDED_USER_IDS } from '@/lib/admin/exclusions';
import { fetchAdminMetricsComparison } from './admin-metrics/admin-metrics-comparison';
import { resolveRange, buildPreviousRange } from './admin-metrics/admin-metrics-helpers';

export type AdminOverview = Awaited<ReturnType<typeof fetchAdminOverview>>;

/** One cutoff, one Auth scan and the same definitions used by the detailed report. */
export async function fetchAdminOverview(period?: string, excludeInternal = true, now = new Date(), customDays?: number) {
  const range = resolveRange(period, customDays, now);
  const window = { ...range, period: range.label, timeZone: ADMIN_TIME_ZONE };
  const excludedUserIds = excludeInternal ? ADMIN_EXCLUDED_USER_IDS : [];
  const activity = readOverviewActivity(range, excludeInternal);
  const registrations = boundedRead(readAdminRegistrations, 5000);
  const comparison = boundedRead(() => fetchAdminMetricsComparison(period, {
    excludeUserIds: excludedUserIds, excludeManualAdminTopups: excludeInternal,
    customDays, now, registrations, readOnly: true, hourly: range.days === 1,
  }), 6500);
  const users = registrations.then(records => {
    if (!records) return null;
    const accounts = selectAdminRegistrations(records, window, excludedUserIds);
    return {
      confirmed: accounts.filter(account => Boolean(account.confirmed_at)).length,
      recent: accounts.slice(0, 12).map(account => ({
        id: account.id, email: account.email ?? null, createdAt: account.created_at,
      })),
      // Sent only to a server component streamed below the chart.
      summary: readRegistrationProfiles(accounts).then(profiles => summarizeAdminRegistrations(accounts, profiles)),
    };
  });
  const [results, accounts] = await Promise.all([comparison, users]);
  return { window, activity, previous: buildPreviousRange(range), users: accounts, comparison: results, excludeInternal, loadedAt: new Date().toISOString() };
}
