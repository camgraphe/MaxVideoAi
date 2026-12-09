import type { AdminMetrics, AdminMetricsComparison } from '@/lib/admin/types';
import type { LedgerRow, PulseCard, RevenueBoardRow } from './insights-types';
import {
  formatAverage,
  formatAverageTicket,
  formatCurrency,
  formatDay,
  formatDeltaLabel,
  formatNumber,
  formatSignedCurrency,
  resolveDeltaTone,
} from './insights-formatters';
import { describeRange } from './insights-navigation';
import {
  compareValues,
  findPeakAmountSeriesPoint,
  findPeakTimeSeriesPoint,
  summarizeWalletFlow,
  sumAmountSeries,
  sumTimeSeries,
} from './insights-series-helpers';

export function buildRevenueBoardRows(comparison: AdminMetricsComparison): RevenueBoardRow[] {
  const signupsCurrent = sumTimeSeries(comparison.current.signupsDaily);
  const signupsPrevious = sumTimeSeries(comparison.previous.signupsDaily);
  const { walletAvailable } = comparison;
  const currentFlow = summarizeWalletFlow({
    topups: comparison.current.topupsDaily,
    grossCharges: comparison.current.chargesDaily,
    refunds: comparison.current.refundsDaily,
    creditReversals: comparison.current.creditReversalsDaily,
  });
  const previousFlow = summarizeWalletFlow({
    topups: comparison.previous.topupsDaily,
    grossCharges: comparison.previous.chargesDaily,
    refunds: comparison.previous.refundsDaily,
    creditReversals: comparison.previous.creditReversalsDaily,
  });

  const rows: Array<{
    label: string;
    current: number | null;
    previous: number | null;
    formatValue: (value: number) => string;
    helper: string;
    positiveIsGood?: boolean;
    dollarChange?: boolean;
  }> = [
    {
      label: 'New accounts',
      current: comparison.registrationsAvailable ? signupsCurrent : null,
      previous: comparison.registrationsAvailable ? signupsPrevious : null,
      formatValue: formatNumber,
      helper: 'Accounts created in Supabase Auth',
    },
    {
      label: 'Active accounts',
      current: comparison.current.activeAccountsTotal,
      previous: comparison.previous.activeAccountsTotal,
      formatValue: formatNumber,
      helper: 'Unique accounts with a completed generation in each period',
    },
    {
      label: 'Wallet top-ups',
      current: walletAvailable ? currentFlow.topups.amountUsd : null,
      previous: walletAvailable ? previousFlow.topups.amountUsd : null,
      formatValue: formatCurrency,
      helper: walletAvailable
        ? `${formatNumber(currentFlow.topups.count)} loads now vs ${formatNumber(previousFlow.topups.count)} before · credits in USD`
        : 'Credits added to wallets in USD',
    },
    {
      label: 'Gross render charges',
      current: walletAvailable ? currentFlow.grossCharges.amountUsd : null,
      previous: walletAvailable ? previousFlow.grossCharges.amountUsd : null,
      formatValue: formatCurrency,
      helper: walletAvailable
        ? `${formatNumber(currentFlow.grossCharges.count)} current debits vs ${formatNumber(previousFlow.grossCharges.count)} previous`
        : 'Generation charges before refunds',
    },
    {
      label: 'Refunds',
      current: walletAvailable ? currentFlow.refunds.amountUsd : null,
      previous: walletAvailable ? previousFlow.refunds.amountUsd : null,
      formatValue: formatCurrency,
      helper: walletAvailable
        ? `${formatNumber(currentFlow.refunds.count)} current credits vs ${formatNumber(previousFlow.refunds.count)} previous`
        : 'Generation refunds credited to wallets',
      positiveIsGood: false,
    },
    {
      label: 'Net render spend',
      current: walletAvailable ? currentFlow.netSpendUsd : null,
      previous: walletAvailable ? previousFlow.netSpendUsd : null,
      formatValue: formatCurrency,
      helper: 'Gross render charges minus refunds within each comparison window',
      dollarChange: true,
    },
    {
      label: 'Wallet balance delta',
      current: walletAvailable ? currentFlow.walletBalanceDeltaUsd : null,
      previous: walletAvailable ? previousFlow.walletBalanceDeltaUsd : null,
      formatValue: formatSignedCurrency,
      helper: 'Top-ups plus refunds minus generation charges and payment-credit reversals',
      dollarChange: true,
    },
    {
      label: 'Avg wallet ticket',
      current: walletAvailable ? currentFlow.topups.amountUsd / (currentFlow.topups.count || 1) : null,
      previous: walletAvailable ? previousFlow.topups.amountUsd / (previousFlow.topups.count || 1) : null,
      formatValue: (value) => value ? formatCurrency(value, { precise: true }) : '—',
      helper: 'Average amount per wallet load',
    },
    {
      label: 'Avg charge ticket',
      current: walletAvailable ? currentFlow.grossCharges.amountUsd / (currentFlow.grossCharges.count || 1) : null,
      previous: walletAvailable ? previousFlow.grossCharges.amountUsd / (previousFlow.grossCharges.count || 1) : null,
      formatValue: (value) => value ? formatCurrency(value, { precise: true }) : '—',
      helper: 'Average amount per render charge event',
    },
  ];

  return rows.map((row) => {
    if (row.current === null || row.previous === null) {
      return {
        label: row.label,
        current: row.current === null ? 'Unavailable' : row.formatValue(row.current),
        previous: row.previous === null ? 'Unavailable' : row.formatValue(row.previous),
        delta: '—',
        helper: row.helper,
      };
    }
    const delta = compareValues(row.current, row.previous);
    return {
      label: row.label,
      current: row.formatValue(row.current),
      previous: row.formatValue(row.previous),
      delta: row.dollarChange ? formatSignedCurrency(Math.round(delta.absoluteChange * 100) / 100) : formatDeltaLabel(delta),
      helper: row.helper,
      tone: resolveDeltaTone(delta, row.positiveIsGood),
    };
  });
}

export function buildPulseCards(metrics: AdminMetrics, comparison: AdminMetricsComparison): PulseCard[] {
  const signupsCurrent = sumTimeSeries(comparison.current.signupsDaily);
  const signupsPrevious = sumTimeSeries(comparison.previous.signupsDaily);
  const activeCurrent = sumTimeSeries(comparison.current.activeAccountsDaily);
  const activePrevious = sumTimeSeries(comparison.previous.activeAccountsDaily);
  const topupsCurrent = sumAmountSeries(comparison.current.topupsDaily);
  const topupsPrevious = sumAmountSeries(comparison.previous.topupsDaily);
  const currentFlow = summarizeWalletFlow({
    topups: comparison.current.topupsDaily,
    grossCharges: comparison.current.chargesDaily,
    refunds: comparison.current.refundsDaily,
    creditReversals: comparison.current.creditReversalsDaily,
  });
  const previousFlow = summarizeWalletFlow({
    topups: comparison.previous.topupsDaily,
    grossCharges: comparison.previous.chargesDaily,
    refunds: comparison.previous.refundsDaily,
    creditReversals: comparison.previous.creditReversalsDaily,
  });

  const signupsPeak = findPeakTimeSeriesPoint(comparison.current.signupsDaily);
  const activePeak = findPeakTimeSeriesPoint(comparison.current.activeAccountsDaily);
  const chargesPeak = findPeakAmountSeriesPoint(comparison.current.chargesDaily);

  return [
    createPulseCard({
      label: 'Signups',
      current: signupsCurrent,
      previous: signupsPrevious,
      formatValue: formatNumber,
      helper: signupsPeak
        ? `Peak ${formatDay(signupsPeak.date)} · ${formatAverage(signupsCurrent / metrics.range.days)} per day`
        : `No signup peak in the current ${describeRange(metrics.range.label)}`,
    }),
    createPulseCard({
      label: 'Active account-days',
      current: activeCurrent,
      previous: activePrevious,
      formatValue: formatNumber,
      helper: activePeak
        ? `Peak ${formatDay(activePeak.date)} · summed daily activity, not distinct users`
        : 'No activity in this range',
    }),
    createPulseCard({
      label: 'Wallet top-ups',
      current: topupsCurrent.amountUsd,
      previous: topupsPrevious.amountUsd,
      formatValue: (value) => formatCurrency(value),
      helper: topupsCurrent.count
        ? `${formatNumber(topupsCurrent.count)} loads · avg ${formatAverageTicket(topupsCurrent)}`
        : 'No wallet loads in the current range',
    }),
    createPulseCard({
      label: 'Gross render charges',
      current: currentFlow.grossCharges.amountUsd,
      previous: previousFlow.grossCharges.amountUsd,
      formatValue: (value) => formatCurrency(value),
      helper: chargesPeak
        ? `${formatNumber(currentFlow.grossCharges.count)} debits · ${formatCurrency(currentFlow.refunds.amountUsd)} refunded · ${formatCurrency(currentFlow.netSpendUsd)} net spend · peak ${formatDay(chargesPeak.date)}`
        : 'No render charges in the current range',
    }),
  ];
}

export function createPulseCard({
  label,
  current,
  previous,
  formatValue,
  helper,
  positiveIsGood = true,
}: {
  label: string;
  current: number;
  previous: number;
  formatValue: (value: number) => string;
  helper: string;
  positiveIsGood?: boolean;
}): PulseCard {
  const delta = compareValues(current, previous);
  return {
    label,
    value: formatValue(current),
    previousValue: formatValue(previous),
    delta: formatDeltaLabel(delta),
    helper,
    tone: resolveDeltaTone(delta, positiveIsGood),
  };
}

export function buildRecentLedgerRows(series: AdminMetrics['timeseries']): LedgerRow[] {
  const signupsMap = new Map(series.signupsDaily.map((point) => [point.date, point.value]));
  const activeMap = new Map(series.activeAccountsDaily.map((point) => [point.date, point.value]));
  const topupsMap = new Map(series.topupsDaily.map((point) => [point.date, point.amountCents]));
  const chargesMap = new Map(series.chargesDaily.map((point) => [point.date, point.amountCents]));
  const refundsMap = new Map(series.refundsDaily.map((point) => [point.date, point.amountCents]));

  const dates = Array.from(
    new Set([
      ...signupsMap.keys(), ...activeMap.keys(), ...topupsMap.keys(), ...chargesMap.keys(), ...refundsMap.keys(),
    ])
  )
    .sort((a, b) => a.localeCompare(b))
    .slice(-7)
    .reverse();

  return dates.map((date) => {
    const topupCents = topupsMap.get(date);
    const chargeCents = chargesMap.get(date);
    const refundCents = refundsMap.get(date);
    return {
      date,
      signups: signupsMap.get(date) ?? null,
      active: activeMap.get(date) ?? null,
      topupsUsd: topupCents === undefined ? null : topupCents / 100,
      grossChargesUsd: chargeCents === undefined ? null : chargeCents / 100,
      refundsUsd: refundCents === undefined ? null : refundCents / 100,
      netSpendUsd: chargeCents === undefined || refundCents === undefined ? null : (chargeCents - refundCents) / 100,
    };
  });
}

export function buildMonthlyRows(metrics: AdminMetrics) {
  const map = new Map<
    string,
    {
      month: string;
      signups: number | null;
      topupsUsd: number;
      grossChargesUsd: number;
      refundsUsd: number;
      netSpendUsd: number;
    }
  >();

  const emptyRow = (month: string) => ({
    month,
    signups: metrics.totals.totalAccounts === null ? null : 0,
    topupsUsd: 0,
    grossChargesUsd: 0,
    refundsUsd: 0,
    netSpendUsd: 0,
  });

  metrics.monthly.signupsMonthly.forEach((point) => {
    const key = point.date;
    const existing = map.get(key) ?? emptyRow(point.date);
    existing.signups = point.value;
    map.set(key, existing);
  });

  metrics.monthly.topupsMonthly.forEach((point) => {
    const key = point.date;
    const existing = map.get(key) ?? emptyRow(point.date);
    existing.topupsUsd = point.amountCents / 100;
    map.set(key, existing);
  });

  metrics.monthly.chargesMonthly.forEach((point) => {
    const key = point.date;
    const existing = map.get(key) ?? emptyRow(point.date);
    existing.grossChargesUsd = point.amountCents / 100;
    existing.netSpendUsd = existing.grossChargesUsd - existing.refundsUsd;
    map.set(key, existing);
  });

  metrics.monthly.refundsMonthly.forEach((point) => {
    const key = point.date;
    const existing = map.get(key) ?? emptyRow(point.date);
    existing.refundsUsd = point.amountCents / 100;
    existing.netSpendUsd = existing.grossChargesUsd - existing.refundsUsd;
    map.set(key, existing);
  });

  return Array.from(map.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-6)
    .reverse();
}
