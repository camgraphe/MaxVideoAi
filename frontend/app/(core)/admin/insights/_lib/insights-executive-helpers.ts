import { Activity, AlertTriangle, BadgeDollarSign, ChartLine, RotateCcw, TrendingUp, Users, Wallet } from 'lucide-react';
import type { AdminMetricItem } from '@/components/admin-system/surfaces/AdminMetricGrid';
import type { AdminMetrics, AdminMetricsComparison } from '@/lib/admin/types';
import { buildAdminWalletReportHref } from '@/lib/admin/transaction-history';
import type { FocusMetric, PrioritySignal } from './insights-types';
import {
  formatCurrency,
  formatDeltaLabel,
  formatNarrativeDelta,
  formatNumber,
  formatPercent,
  formatSignedCurrency,
  resolveDeltaTone,
} from './insights-formatters';
import { buildInsightsHref, describeRange, FOCUS_OPTIONS } from './insights-navigation';
import { compareValues, summarizeWalletFlow, sumAmountSeries, sumTimeSeries } from './insights-series-helpers';

export function buildExecutiveMetrics(
  metrics: AdminMetrics,
  comparison: AdminMetricsComparison,
  humanRange: string
): AdminMetricItem[] {
  const signupsCurrent = sumTimeSeries(comparison.current.signupsDaily);
  const signupsPrevious = sumTimeSeries(comparison.previous.signupsDaily);
  const signupsDelta = compareValues(signupsCurrent, signupsPrevious);
  const currentFlow = summarizeWalletFlow(comparison.current);
  const previousFlow = summarizeWalletFlow(comparison.previous);
  const topupsDelta = compareValues(currentFlow.topups.amountUsd, previousFlow.topups.amountUsd);
  const chargesDelta = compareValues(currentFlow.grossCharges.amountUsd, previousFlow.grossCharges.amountUsd);
  const refundsDelta = compareValues(currentFlow.refunds.amountUsd, previousFlow.refunds.amountUsd);
  const netSpendDelta = compareValues(currentFlow.netSpendUsd, previousFlow.netSpendUsd);
  const balanceDelta = currentFlow.walletBalanceDeltaUsd === null || previousFlow.walletBalanceDeltaUsd === null
    ? null
    : compareValues(currentFlow.walletBalanceDeltaUsd, previousFlow.walletBalanceDeltaUsd);
  const activationGap = metrics.funnels.missedActivationWithin30dUsers;

  return [
    {
      label: 'Signups',
      value: formatNumber(signupsCurrent),
      helper: `${formatDeltaLabel(signupsDelta)} vs previous ${humanRange}`,
      tone: resolveDeltaTone(signupsDelta),
      icon: Users,
    },
    {
      label: 'Wallet top-ups',
      value: formatCurrency(currentFlow.topups.amountUsd),
      helper: `${formatNumber(currentFlow.topups.count)} loads · ${formatDeltaLabel(topupsDelta)} vs previous`,
      tone: resolveDeltaTone(topupsDelta),
      icon: Wallet,
    },
    {
      label: 'Gross render charges',
      value: formatCurrency(currentFlow.grossCharges.amountUsd),
      helper: `${formatNumber(currentFlow.grossCharges.count)} debits · ${formatDeltaLabel(chargesDelta)} vs previous`,
      tone: resolveDeltaTone(chargesDelta),
      icon: ChartLine,
    },
    {
      label: 'Refunds',
      value: formatCurrency(currentFlow.refunds.amountUsd),
      helper: `${formatNumber(currentFlow.refunds.count)} credits · ${formatDeltaLabel(refundsDelta)} vs previous`,
      tone: resolveDeltaTone(refundsDelta, false),
      icon: RotateCcw,
    },
    {
      label: 'Net render spend',
      value: formatCurrency(currentFlow.netSpendUsd),
      helper: `Gross charges minus refunds · previous ${formatCurrency(previousFlow.netSpendUsd)}`,
      tone: resolveDeltaTone(netSpendDelta),
      icon: BadgeDollarSign,
    },
    {
      label: 'Wallet balance delta',
      value: formatSignedCurrency(currentFlow.walletBalanceDeltaUsd),
      helper: `Wallet credits and wallet-funded debits · previous ${formatSignedCurrency(previousFlow.walletBalanceDeltaUsd)}`,
      tone: balanceDelta ? resolveDeltaTone(balanceDelta) : 'default',
      icon: TrendingUp,
    },
    {
      label: '30-day activation gap',
      value: formatNumber(activationGap),
      helper: 'Wallet customers without a successful generation started by day 30',
      tone: activationGap === 0 ? 'success' : 'warning',
      icon: Activity,
    },
    {
      label: 'Failure rate',
      value: metrics.health.available ? formatPercent(metrics.health.failedRendersRate30d) : 'Unavailable',
      helper: `${formatNumber(metrics.health.failedRenders30d)} unresolved failures`,
      tone: metrics.health.failedRenders30d ? 'warning' : 'success',
      icon: AlertTriangle,
    },
  ];
}

export function buildPrioritySignals(
  metrics: AdminMetrics | null,
  comparison: AdminMetricsComparison,
  humanRange: string,
  excludeAdmin: boolean,
): PrioritySignal[] {
  const walletFlow = summarizeWalletFlow(comparison.current);
  const funding = comparison.current.walletFunding;
  const walletSignal: PrioritySignal = {
    label: 'Wallet balance change',
    value: formatSignedCurrency(walletFlow.walletBalanceDeltaUsd),
    helper: funding
      ? `${formatCurrency(walletFlow.topups.amountUsd)} in credits + ${formatCurrency(funding.refundCents / 100)} in wallet refunds − ${formatCurrency(funding.chargeCents / 100)} in wallet charges${funding.creditReversalCents ? ` − ${formatCurrency(funding.creditReversalCents / 100)} in payment-credit reversals` : ''} across ${humanRange}.`
      : 'Wallet activity could not be loaded.',
    href: buildAdminWalletReportHref(comparison.range, excludeAdmin),
    tone: walletFlow.walletBalanceDeltaUsd !== null && walletFlow.walletBalanceDeltaUsd >= 0 ? 'success' : 'warning',
  };
  if (!metrics) return [walletSignal];

  const activationGap = metrics.funnels.missedActivationWithin30dUsers;
  const flaggedEngines = metrics.health.failedByEngine30d.filter((row) => row.failedCount30d > 0);
  const topEngine = metrics.engines[0];

  return [
    walletSignal,
    {
      label: '30-day activation gap',
      value: formatNumber(activationGap),
      helper: 'Wallet customers who started no successful generation within 30 days of their first top-up, among accounts whose window has closed.',
      href: '/admin/users',
      tone: activationGap === 0 ? 'success' : 'warning',
    },
    {
      label: 'Open failures',
      value: metrics.health.available ? (metrics.health.failedRenders30d ? formatNumber(metrics.health.failedRenders30d) : 'Clear') : 'Unavailable',
      helper: !metrics.health.available ? 'Failure data could not be loaded.' : flaggedEngines.length
        ? `${formatNumber(flaggedEngines.length)} engine${flaggedEngines.length > 1 ? 's' : ''} still impacted by unresolved failures.`
        : metrics.health.failedRenders30d ? 'Engine breakdown unavailable.' : 'No unresolved failures in the selected period.',
      href: '/admin/jobs',
      tone: !metrics.health.available || metrics.health.failedRenders30d ? 'warning' : 'success',
    },
    {
      label: 'Render spend concentration',
      value: topEngine ? formatPercent(topEngine.shareOfTotalRevenue30d) : '—',
      helper: topEngine
        ? `${topEngine.engineLabel} is the current lead engine by 30-day charge volume.`
        : 'No engine demand recorded yet.',
      href: '/admin/engines',
      tone: topEngine && topEngine.shareOfTotalRevenue30d > 0.55 ? 'warning' : 'default',
    },
  ];
}

export function buildInsightsRailItems(
  metrics: AdminMetrics,
  comparison: AdminMetricsComparison,
  excludeAdmin: boolean,
  focus: FocusMetric
) {
  const topupsCurrent = sumAmountSeries(comparison.current.topupsDaily);
  return [
    { label: 'Users', href: '/admin/users', meta: formatNumber(metrics.totals.totalAccounts) },
    { label: 'Transactions', href: '/admin/transactions', meta: formatCurrency(topupsCurrent.amountUsd) },
    { label: 'Jobs', href: '/admin/jobs', meta: metrics.health.failedRenders30d ? formatNumber(metrics.health.failedRenders30d) : 'Clear' },
    { label: 'Engines', href: '/admin/engines', meta: formatNumber(metrics.engines.length) },
    {
      label: 'Focus',
      href: buildInsightsHref({ range: metrics.range.label, excludeAdmin, focus }),
      active: true,
      meta: FOCUS_OPTIONS.find((option) => option.key === focus)?.label ?? focus,
    },
  ];
}

export function buildQuickInsights(metrics: AdminMetrics, comparison: AdminMetricsComparison): string[] {
  const insights: string[] = [];
  const humanRange = describeRange(metrics.range.label);
  const signupsDelta = compareValues(sumTimeSeries(comparison.current.signupsDaily), sumTimeSeries(comparison.previous.signupsDaily));
  const walletFlow = summarizeWalletFlow(comparison.current);
  const topEngine = metrics.engines[0];
  const flaggedEngines = metrics.health.failedByEngine30d.filter((row) => row.failedCount30d > 0);
  const reversalNote = walletFlow.creditReversals.amountUsd > 0
    ? `, ${formatCurrency(walletFlow.creditReversals.amountUsd)} credit reversals`
    : '';

  insights.push(`Signups are ${formatNarrativeDelta(signupsDelta)} versus the previous ${humanRange}.`);
  insights.push(
    `Wallet flow in the current ${humanRange}: ${formatCurrency(walletFlow.topups.amountUsd)} top-ups, ${formatCurrency(walletFlow.grossCharges.amountUsd)} gross charges, ${formatCurrency(walletFlow.refunds.amountUsd)} refunds${reversalNote}, and ${formatCurrency(walletFlow.netSpendUsd)} net render spend (${formatSignedCurrency(walletFlow.walletBalanceDeltaUsd)} wallet delta).`
  );
  insights.push(
    `Funnel today: ${formatPercent(metrics.funnels.signupToTopUpConversion)} signup → top-up, then ${formatPercent(metrics.funnels.topUpToRenderConversion30d)} top-up → first render within 30 days.`
  );

  if (topEngine) {
    insights.push(
      `${topEngine.engineLabel} leads the engine mix with ${formatCurrency(topEngine.rendersAmount30dUsd)} and ${formatPercent(topEngine.shareOfTotalRevenue30d)} of 30-day revenue.`
    );
  }

  if (flaggedEngines.length) {
    insights.push(`${formatNumber(flaggedEngines.length)} engine${flaggedEngines.length > 1 ? 's' : ''} still show unresolved failures.`);
  } else {
    insights.push('No unresolved failures detected in the selected period.');
  }

  return insights;
}
