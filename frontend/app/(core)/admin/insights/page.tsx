import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { fetchAdminMetrics, fetchAdminMetricsComparison } from '@/server/admin-metrics';
import { AdminPageHeader } from '@/components/admin-system/shell/AdminPageHeader';
import { AdminSection } from '@/components/admin-system/shell/AdminSection';
import { AdminNotice } from '@/components/admin-system/feedback/AdminNotice';
import { requireAdmin } from '@/server/admin';
import { ADMIN_EXCLUDED_USER_IDS, resolveExcludeAdminParam } from '@/lib/admin/exclusions';
import { ADMIN_TIME_ZONE, formatAdminReportingTime } from '@/lib/admin/reporting-window';
import { buildAdminUsersHref, parseAdminReportingInstant } from '@/lib/admin/registration-reporting';
import { readAdminRegistrations } from '@/server/admin-registrations';
import type { ChartGranularity, PageProps } from './_lib/insights-types';
import {
  buildBehaviorStats,
  buildFocusMetricData,
  buildFunnelSteps,
  buildMonthlyRows,
  buildPrioritySignals,
  buildRecentLedgerRows,
  buildRevenueBoardRows,
} from './_lib/insights-helpers';
import {
  buildInsightsHref,
  describeRange,
  resolveComparison,
  resolveCustomDays,
  resolveFocusParam,
  resolveGranularity,
} from './_lib/insights-navigation';
import {
  BehaviorGrid,
  DailyLedgerTable,
  EngineMixTable,
  FunnelRows,
  HealthPanel,
  InsightsControls,
  MetricFocusTabs,
  MonthlyRollupTable,
  PrioritySignalPanel,
  RevenueBoardTable,
  StripePaymentsPanel,
  TopSpendersTable,
} from './_components/InsightsPanels';
import { ComparisonChart } from './_components/InsightsChartSurfaces';
import { InsightsTrendSummary } from './_components/InsightsTrendSummary';
import { SonioxDictationUsagePanel } from './_components/SonioxDictationUsagePanel';

export default async function AdminInsightsPage(props: PageProps) {
  const searchParams = await props.searchParams;
  try {
    await requireAdmin();
  } catch (error) {
    console.warn('[admin/insights] access denied', error);
    notFound();
  }

  const excludeAdmin = resolveExcludeAdminParam(searchParams?.excludeAdmin);
  const focus = resolveFocusParam(searchParams?.focus);
  const customDays = resolveCustomDays(searchParams?.days);
  const compare = resolveComparison(searchParams?.compare);
  const now = new Date();
  const requestedCutoff = parseAdminReportingInstant(searchParams?.asOf);
  const cutoff = requestedCutoff && requestedCutoff <= now ? requestedCutoff : undefined;
  const queryOptions = {
    excludeUserIds: excludeAdmin ? ADMIN_EXCLUDED_USER_IDS : [],
    excludeManualAdminTopups: excludeAdmin,
    customDays,
    now: cutoff ?? now,
    registrations: readAdminRegistrations(),
  };

  const [metrics, comparison] = await Promise.all([
    fetchAdminMetrics(searchParams?.range, queryOptions).catch((error) => {
      console.warn('[admin/insights] additional metrics unavailable', error);
      return null;
    }),
    fetchAdminMetricsComparison(searchParams?.range, queryOptions),
  ]);

  const { range, previousRange } = comparison;
  const rolling24Hours = range.label === '24h';
  const today = range.label === 'today';
  const granularity: ChartGranularity = range.days >= 14 ? resolveGranularity(searchParams?.grain) : 'daily';
  const humanRange = describeRange(range.label, range.days);
  const focusMetric = buildFocusMetricData(focus, comparison, humanRange);
  const chartNotes = [
    focusMetric.unavailable ? null : focusMetric.description,
    granularity === 'weekly' && range.days % 7 ? `The first bucket covers ${range.days % 7} days.` : null,
    rolling24Hours ? 'The chart labels each 24-hour window by its end time.' : null,
    !rolling24Hours && !focusMetric.unavailable ? 'The latest bucket includes today in progress and appears as an open point.' : null,
  ].filter(Boolean).join(' ');
  const revenueBoardRows = buildRevenueBoardRows(comparison);
  const details = comparison.walletAvailable && comparison.current.activeAccountsTotal !== null ? metrics : null;
  const prioritySignals = buildPrioritySignals(details, comparison, humanRange, excludeAdmin);
  const dailyLedgerRows = buildRecentLedgerRows(comparison.current);
  const flaggedHealthRows = (details?.health.failedByEngine30d ?? [])
    .filter((row) => row.failedCount30d > 0 || row.failureRate30d > 0)
    .sort((a, b) => b.failedCount30d - a.failedCount30d || b.failureRate30d - a.failureRate30d);

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        eyebrow="Analytics"
        title="Insights"
        description={excludeAdmin
          ? 'Customer activity excludes Camgraph Admin and manually granted wallet credits.'
          : 'Wallet activity and generation usage, including internal activity.'}
      />

      <InsightsControls
        current={range.label}
        days={range.days}
        excludeAdmin={excludeAdmin}
        focus={focus}
        grain={granularity}
        compare={compare}
        asOf={range.to}
      />

      <div className="space-y-1 text-xs text-text-secondary">
        <p>
          {formatAdminReportingTime(range.from)} – {formatAdminReportingTime(range.to)} · {ADMIN_TIME_ZONE}
          <Link
            href={buildInsightsHref({ range: range.label, days: range.days, excludeAdmin, focus, grain: granularity, compare })}
            prefetch={false}
            className="ml-3 text-brand hover:underline"
          >
            Refresh period
          </Link>
        </p>
        <p>Previous period · {formatAdminReportingTime(previousRange.from)} – {formatAdminReportingTime(previousRange.to)}</p>
      </div>

      <section aria-labelledby="insights-trend-heading" className="min-w-0">
        <h2 id="insights-trend-heading" className="sr-only">Activity over time</h2>
        <InsightsTrendSummary metric={focusMetric} humanRange={humanRange} showComparison={compare} rolling24Hours={rolling24Hours} />
        <div className="mt-4 min-w-0">
          <ComparisonChart
            ariaLabel={today ? `${focus === 'signups' ? 'Signups' : focusMetric.label} today` : `${focusMetric.label} over the last ${humanRange}`}
            theme={focusMetric.theme}
            valueKind={focusMetric.valueKind}
            granularity={granularity}
            showComparison={compare}
            currentPoints={focusMetric.currentPoints}
            previousPoints={focusMetric.previousPoints}
            lastPointIsPartial={!rolling24Hours}
            unavailable={focusMetric.unavailable}
            weeklyValues={focusMetric.weeklyValues}
            excludeInternal={excludeAdmin}
            tabs={<MetricFocusTabs
              current={focus}
              range={range.label}
              days={range.days}
              excludeAdmin={excludeAdmin}
              grain={granularity}
              compare={compare}
              asOf={range.to}
            />}
          />
        </div>
        {chartNotes ? <p className="mt-1 text-xs text-text-muted">{chartNotes}</p> : null}
        {focus === 'signups' && !focusMetric.unavailable ? (
          <Link href={buildAdminUsersHref(range, excludeAdmin)} prefetch={false} className="mt-2 inline-flex text-xs font-medium text-brand hover:underline">
            View accounts in period
          </Link>
        ) : null}
      </section>

      <AdminSection
        title="Activity & wallet"
        contentClassName="pt-0"
      >
        <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(270px,0.85fr)]">
          <div className="min-w-0 space-y-4">
            <RevenueBoardTable rows={revenueBoardRows.slice(0, 4)} compact />
            <StripePaymentsPanel comparison={comparison} excludeAdmin={excludeAdmin} />
          </div>
          <PrioritySignalPanel signals={prioritySignals} />
        </div>
      </AdminSection>

      <div id="soniox-usage" className="scroll-mt-6">
        <Suspense fallback={<p role="status" className="text-sm text-text-muted">Loading Soniox usage…</p>}>
          <SonioxDictationUsagePanel />
        </Suspense>
      </div>

      <details className="group border-t border-hairline pt-4">
        <summary className="cursor-pointer text-base font-semibold text-text-primary">Wallet & activation details</summary>
        <p className="mt-1 text-sm text-text-secondary">Refunds, spend, conversion and top paying accounts.</p>
        <div className="mt-5 grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_380px]">
          <div className="space-y-5">
            <RevenueBoardTable rows={revenueBoardRows.slice(4)} />
            {details ? (
              <>
                <FunnelRows steps={buildFunnelSteps(details)} />
                <BehaviorGrid stats={buildBehaviorStats(details)} />
              </>
            ) : <AdminNotice tone="warning">Activation data unavailable</AdminNotice>}
          </div>
          {details ? <TopSpendersTable whales={details.behavior.whalesTop10} /> : null}
        </div>
      </details>

      <details className="group border-t border-hairline pt-4">
        <summary className="cursor-pointer text-base font-semibold text-text-primary">Engine demand and reliability</summary>
        <p className="mt-1 text-sm text-text-secondary">Model demand covers the last 30 days. Reliability follows the selected period.</p>
        {details ? <div className="mt-5 grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_360px]">
          <EngineMixTable engines={details.engines.slice(0, 10)} />
          <HealthPanel
            failedRenders={details.health.failedRenders30d}
            failureRate={details.health.failedRendersRate30d}
            flaggedRows={flaggedHealthRows}
            metrics={details}
          />
        </div> : <AdminNotice tone="warning">Engine data unavailable</AdminNotice>}
      </details>

      <details className="group border-t border-hairline pt-4">
        <summary className="cursor-pointer text-base font-semibold text-text-primary">Ledger and monthly totals</summary>
        <p className="mt-1 text-sm text-text-secondary">Recent activity and six-month totals.</p>
        <div className="mt-5 grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_360px]">
          <DailyLedgerTable rows={dailyLedgerRows} rolling24Hours={rolling24Hours} />
          {comparison.walletAvailable && metrics
            ? <MonthlyRollupTable rows={buildMonthlyRows(metrics)} />
            : <AdminNotice tone="warning">Monthly wallet data unavailable</AdminNotice>}
        </div>
      </details>
    </div>
  );
}
