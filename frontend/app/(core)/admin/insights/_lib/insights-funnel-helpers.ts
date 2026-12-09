import type { AdminMetrics } from '@/lib/admin/types';
import type { FunnelStep, SmallStat } from './insights-types';
import { formatAverage, formatDays, formatNumber, formatPercent } from './insights-formatters';

export function buildBehaviorStats(metrics: AdminMetrics): SmallStat[] {
  const { signupCohort } = metrics.funnels;
  return [
    {
      label: 'Signup → Top-up',
      value: signupCohort?.registrations === 0 ? '—' : formatPercent(metrics.funnels.signupToTopUpConversion),
      helper: signupCohort
        ? `${formatNumber(signupCohort.topups)} of ${formatNumber(signupCohort.registrations)} signups loaded their wallet within ${signupCohort.days} days${signupCohort.inProgress ? ' · cohort in progress' : ''}`
        : 'Signup cohort or wallet data unavailable',
    },
    {
      label: 'Top-up → First render',
      value: formatPercent(metrics.funnels.topUpToRenderConversion30d),
      helper: `${formatNumber(metrics.funnels.convertedWithin30dUsers)} users converted within 30 days · all-time top-up cohort`,
    },
    {
      label: 'Avg days to first top-up',
      value: formatDays(metrics.funnels.avgTimeSignupToFirstTopUpDays),
      helper: 'From signup to first wallet load for this period’s signup cohort',
    },
    {
      label: 'Avg days to first render',
      value: formatDays(metrics.funnels.avgTimeTopUpToFirstRenderDays),
      helper: 'From first top-up to first completed render',
    },
    {
      label: 'Avg renders / paying user',
      value: formatAverage(metrics.behavior.avgRendersPerPayingUser30d),
      helper: `Median ${formatAverage(metrics.behavior.medianRendersPerPayingUser30d)} over 30 days`,
    },
    {
      label: 'Returning users (7d)',
      value: formatNumber(metrics.behavior.returningUsers7d),
      helper: 'Completed renders in both the last 7 days and the previous 7 days',
      tone: metrics.behavior.returningUsers7d ? 'success' : 'default',
    },
  ];
}

export function buildFunnelSteps(metrics: AdminMetrics): FunnelStep[] {
  const { signupCohort } = metrics.funnels;
  if (!signupCohort) return [];
  const hasRegistrations = signupCohort.registrations > 0;
  const conversionRate = metrics.funnels.signupToTopUpConversion;
  return [
    {
      label: 'Signed up',
      value: signupCohort.registrations,
      helper: 'Accounts registered in this period',
      accent: '#2563EB',
      shareOfStart: hasRegistrations ? 1 : 0,
      conversionFromPrevious: null,
    },
    {
      label: 'Loaded wallet',
      value: signupCohort.topups,
      helper: `First wallet top-up within ${signupCohort.days} days${signupCohort.inProgress ? ' · cohort in progress' : ''}`,
      accent: '#CA8A04',
      shareOfStart: conversionRate ?? 0,
      conversionFromPrevious: conversionRate,
    },
  ];
}
