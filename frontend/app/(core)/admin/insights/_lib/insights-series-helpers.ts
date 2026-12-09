import { adminCalendarDayStart, adminReportingWindow, formatAdminReportingTime } from '@/lib/admin/reporting-window';
import type { AdminMetricsComparison, AmountSeriesPoint, TimeSeriesPoint } from '@/lib/admin/types';
import type { ChartTheme, DeltaSnapshot, FocusMetric, FocusMetricData, SmallStat } from './insights-types';
import {
  formatAverage,
  formatAverageTicket,
  formatCurrency,
  formatDay,
  formatDeltaLabel,
  formatNumber,
  resolveDeltaTone,
} from './insights-formatters';

export const CHART_THEMES: Record<FocusMetric, ChartTheme> = {
  signups: {
    bar: '#2563EB',
    line: '#94A3B8',
  },
  active: {
    bar: '#0F766E',
    line: '#94A3B8',
  },
  topups: {
    bar: '#CA8A04',
    line: '#94A3B8',
  },
  charges: {
    bar: '#EA580C',
    line: '#94A3B8',
  },
};

export function buildFocusMetricData(
  focus: FocusMetric,
  comparison: AdminMetricsComparison,
  humanRange: string
): FocusMetricData {
  const rolling24Hours = comparison.range.label === '24h';
  const formatPointLabel = rolling24Hours ? formatAdminReportingTime : formatDay;
  if (focus === 'active') {
    return {
      key: 'active',
      label: 'Active accounts',
      description: 'Accounts that started a generation in the window and completed it. Each chart bucket counts its own unique accounts.',
      unavailable: comparison.current.activeAccountsTotal === null ? 'Generation activity unavailable' : undefined,
      theme: CHART_THEMES.active,
      currentPoints: comparison.current.activeAccountsDaily.map((point) => ({
        date: point.date,
        label: formatPointLabel(point.date),
        value: point.value,
      })),
      previousPoints: comparison.previous.activeAccountsDaily.map((point) => ({
        date: point.date,
        label: formatPointLabel(point.date),
        value: point.value,
      })),
      currentTotal: comparison.current.activeAccountsTotal,
      previousTotal: comparison.previous.activeAccountsTotal,
      weeklyValues: {
        current: comparison.current.activeAccountsByWeek,
        previous: comparison.previous.activeAccountsByWeek,
      },
      valueKind: 'count',
      stats: buildCountSeriesStats(comparison.current.activeAccountsDaily, comparison.previous.activeAccountsDaily, humanRange, {
        totalLabel: 'Daily counts added together',
        totalHelper: 'Accounts can appear on multiple days',
        peakEmptyLabel: 'No activity',
      }),
    };
  }

  if (focus === 'topups') {
    return {
      key: 'topups',
      label: 'Wallet top-ups',
      description: 'Credits added to wallets in USD.',
      unavailable: comparison.walletAvailable ? undefined : 'Wallet data unavailable',
      theme: CHART_THEMES.topups,
      currentPoints: comparison.current.topupsDaily.map((point) => ({
        date: point.date,
        label: formatPointLabel(point.date),
        value: point.amountCents / 100,
      })),
      previousPoints: comparison.previous.topupsDaily.map((point) => ({
        date: point.date,
        label: formatPointLabel(point.date),
        value: point.amountCents / 100,
      })),
      currentTotal: comparison.walletAvailable ? sumAmountSeries(comparison.current.topupsDaily).amountUsd : null,
      previousTotal: comparison.walletAvailable ? sumAmountSeries(comparison.previous.topupsDaily).amountUsd : null,
      valueKind: 'currency',
      stats: buildAmountSeriesStats(comparison.current.topupsDaily, comparison.previous.topupsDaily, humanRange, 'loads'),
    };
  }

  if (focus === 'charges') {
    return {
      key: 'charges',
      label: 'Gross render charges',
      description: 'Generation charges before refunds. Refunds and net spend appear in the wallet table.',
      unavailable: comparison.walletAvailable ? undefined : 'Wallet data unavailable',
      theme: CHART_THEMES.charges,
      currentPoints: comparison.current.chargesDaily.map((point) => ({
        date: point.date,
        label: formatPointLabel(point.date),
        value: point.amountCents / 100,
      })),
      previousPoints: comparison.previous.chargesDaily.map((point) => ({
        date: point.date,
        label: formatPointLabel(point.date),
        value: point.amountCents / 100,
      })),
      currentTotal: comparison.walletAvailable ? sumAmountSeries(comparison.current.chargesDaily).amountUsd : null,
      previousTotal: comparison.walletAvailable ? sumAmountSeries(comparison.previous.chargesDaily).amountUsd : null,
      valueKind: 'currency',
      stats: buildAmountSeriesStats(comparison.current.chargesDaily, comparison.previous.chargesDaily, humanRange, 'gross debits'),
    };
  }

  const signupPoint = (point: TimeSeriesPoint, cutoff: string) => {
    const nextDay = rolling24Hours ? cutoff : adminCalendarDayStart(new Date(point.date), 1).toISOString();
    const from = rolling24Hours ? adminReportingWindow('24h', new Date(cutoff)).from : point.date;
    const to = nextDay < cutoff ? nextDay : cutoff;
    return {
      date: point.date,
      label: formatPointLabel(point.date),
      value: point.value,
      registrationWindow: from < to ? { from, to } : undefined,
    };
  };
  return {
    key: 'signups',
    label: rolling24Hours ? 'Signups' : 'Signups per day',
    description: 'Accounts created in Supabase Auth. Click a point to view its accounts.',
    theme: CHART_THEMES.signups,
    unavailable: comparison.registrationsAvailable ? undefined : 'Registration data unavailable',
    currentPoints: comparison.current.signupsDaily.map((point) => signupPoint(point, comparison.range.to)),
    previousPoints: comparison.previous.signupsDaily.map((point) => signupPoint(point, comparison.previousRange.to)),
    currentTotal: comparison.registrationsAvailable ? sumTimeSeries(comparison.current.signupsDaily) : null,
    previousTotal: comparison.registrationsAvailable ? sumTimeSeries(comparison.previous.signupsDaily) : null,
    valueKind: 'count',
    stats: buildCountSeriesStats(comparison.current.signupsDaily, comparison.previous.signupsDaily, humanRange),
  };
}

export function buildCountSeriesStats(
  currentPoints: TimeSeriesPoint[],
  previousPoints: TimeSeriesPoint[],
  humanRange: string,
  options?: {
    totalLabel?: string;
    totalHelper?: string;
    peakEmptyLabel?: string;
  }
): SmallStat[] {
  const currentTotal = sumTimeSeries(currentPoints);
  const previousTotal = sumTimeSeries(previousPoints);
  const delta = compareValues(currentTotal, previousTotal);
  const average = currentPoints.length ? currentTotal / currentPoints.length : 0;
  const peak = findPeakTimeSeriesPoint(currentPoints);
  const activeDays = currentPoints.filter((point) => point.value > 0).length;

  return [
    {
      label: options?.totalLabel ?? 'Current total',
      value: formatNumber(currentTotal),
      helper: options?.totalHelper ?? `Across ${humanRange}`,
    },
    {
      label: 'Vs previous',
      value: formatDeltaLabel(delta),
      helper: `Previous ${formatNumber(previousTotal)}`,
      tone: resolveDeltaTone(delta),
    },
    {
      label: 'Avg / day',
      value: formatAverage(average),
      helper: `${formatNumber(activeDays)} active days`,
    },
    {
      label: 'Peak day',
      value: peak ? formatDay(peak.date) : '—',
      helper: peak ? formatNumber(peak.value) : options?.peakEmptyLabel ?? 'No activity',
    },
  ];
}

export function buildAmountSeriesStats(
  currentPoints: AmountSeriesPoint[],
  previousPoints: AmountSeriesPoint[],
  humanRange: string,
  countLabel: string
): SmallStat[] {
  const currentTotals = sumAmountSeries(currentPoints);
  const previousTotals = sumAmountSeries(previousPoints);
  const delta = compareValues(currentTotals.amountUsd, previousTotals.amountUsd);
  const peak = findPeakAmountSeriesPoint(currentPoints);

  return [
    {
      label: 'Current amount',
      value: formatCurrency(currentTotals.amountUsd),
      helper: `${formatNumber(currentTotals.count)} ${countLabel} across ${humanRange}`,
    },
    {
      label: 'Vs previous',
      value: formatDeltaLabel(delta),
      helper: `Previous ${formatCurrency(previousTotals.amountUsd)}`,
      tone: resolveDeltaTone(delta),
    },
    {
      label: 'Avg ticket',
      value: currentTotals.count ? formatAverageTicket(currentTotals) : '—',
      helper: currentTotals.count ? 'Per recorded transaction' : 'No transactions',
    },
    {
      label: 'Peak day',
      value: peak ? formatDay(peak.date) : '—',
      helper: peak ? formatCurrency(peak.amountCents / 100) : 'No activity',
    },
  ];
}

export function compareValues(current: number, previous: number): DeltaSnapshot {
  const absoluteChange = current - previous;
  return {
    current,
    previous,
    absoluteChange,
    ratioChange: previous === 0 ? null : absoluteChange / previous,
  };
}

export function sumTimeSeries(points: TimeSeriesPoint[]): number {
  return points.reduce((sum, point) => sum + point.value, 0);
}

export function sumAmountSeries(points: AmountSeriesPoint[]) {
  const totals = points.reduce(
    (accumulator, point) => ({
      amountCents: accumulator.amountCents + point.amountCents,
      count: accumulator.count + point.count,
    }),
    { amountCents: 0, count: 0 }
  );
  return { ...totals, amountUsd: totals.amountCents / 100 };
}

export function summarizeWalletFlow({
  topupsDaily,
  chargesDaily,
  refundsDaily,
  creditReversalsDaily,
  walletFunding,
}: AdminMetricsComparison['current']) {
  const topupTotals = sumAmountSeries(topupsDaily);
  const grossChargeTotals = sumAmountSeries(chargesDaily);
  const refundTotals = sumAmountSeries(refundsDaily);
  const creditReversalTotals = sumAmountSeries(creditReversalsDaily);
  const netSpendCents = grossChargeTotals.amountCents - refundTotals.amountCents;

  return {
    topups: topupTotals,
    grossCharges: grossChargeTotals,
    refunds: refundTotals,
    creditReversals: creditReversalTotals,
    netSpendUsd: netSpendCents / 100,
    walletBalanceDeltaUsd: walletFunding
      ? (topupTotals.amountCents + walletFunding.refundCents - walletFunding.chargeCents - walletFunding.creditReversalCents) / 100
      : null,
  };
}

export function findPeakTimeSeriesPoint(points: TimeSeriesPoint[]): TimeSeriesPoint | null {
  if (!points.length) return null;
  const peak = [...points].sort((a, b) => b.value - a.value)[0];
  return peak?.value > 0 ? peak : null;
}

export function findPeakAmountSeriesPoint(points: AmountSeriesPoint[]): AmountSeriesPoint | null {
  if (!points.length) return null;
  const peak = [...points].sort((a, b) => b.amountCents - a.amountCents)[0];
  return peak?.amountCents > 0 ? peak : null;
}

export function buildChartTicks(maxValue: number): number[] {
  if (!Number.isFinite(maxValue) || maxValue <= 0) {
    return [0, 1];
  }

  const roughStep = maxValue / 4;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const residual = roughStep / magnitude;
  let niceStep = 1;

  if (residual <= 1) {
    niceStep = 1;
  } else if (residual <= 2) {
    niceStep = 2;
  } else if (residual <= 5) {
    niceStep = 5;
  } else {
    niceStep = 10;
  }

  const step = niceStep * magnitude;
  const niceMax = Math.ceil(maxValue / step) * step;
  const tickCount = Math.max(2, Math.round(niceMax / step));

  return Array.from({ length: tickCount + 1 }, (_, index) => Number((index * step).toFixed(4)));
}
