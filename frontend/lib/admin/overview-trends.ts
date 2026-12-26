import { adminTimestamp } from '@/lib/admin/timestamp';
import { ADMIN_TIME_ZONE } from './reporting-window';
import type { AdminMetricsComparison, MetricsRange } from './types';

export const overviewKeys = ['signups', 'active', 'topups', 'charges'] as const;
export type TrendKey = typeof overviewKeys[number];
export type TrendGrain = 'hour' | 'day' | 'week';
export type TrendStyle = 'lines' | 'bars' | 'table';
export type Interval = { from: string; to: string; value: number };
export type TrendPeriod = { total: number; points: Interval[]; weekly?: number[] };
export type OverviewTrend = { key: TrendKey; current: TrendPeriod | null; previous: TrendPeriod | null };

export const trendNames: Record<TrendKey, string> = {
  signups: 'Inscriptions', active: 'Comptes actifs', topups: 'Recharges', charges: 'Débits bruts',
};
export const trendUnits: Record<TrendGrain, string> = { hour: 'heure', day: 'jour', week: 'semaine' };

function period(key: TrendKey, report: AdminMetricsComparison | null, side: 'current' | 'previous'): TrendPeriod | null {
  if (!report) return null;
  const data = report[side];
  if (key === 'signups' ? !report.registrationsAvailable : key === 'active' ? data.activeAccountsTotal === null : !report.walletAvailable) {
    return null;
  }
  const range = side === 'current' ? report.range : report.previousRange;
  const series = key === 'signups' ? data.signupsDaily : key === 'active' ? data.activeAccountsDaily
    : key === 'charges' ? data.chargesDaily : data.topupsDaily;
  const points = series.map((item, index) => ({
    from: item.date, to: series[index + 1]?.date ?? range.to, value: 'amountCents' in item ? item.amountCents : item.value,
  }));
  return key === 'active'
    ? { points, total: data.activeAccountsTotal!, weekly: data.activeAccountsByWeek }
    : { points, total: points.reduce((total, point) => total + point.value, 0) };
}

/** Wallet values remain integer cents all the way to the number formatter. */
export function overviewTrends(comparison: AdminMetricsComparison | null): OverviewTrend[] {
  return overviewKeys.map(key => ({ key, current: period(key, comparison, 'current'), previous: period(key, comparison, 'previous') }));
}

/** Use the original zero-filled calendar days, even when the plot groups them by week. */
export function activeAccountStats(period: TrendPeriod | null, days: number) {
  if (!period || days <= 1 || period.points.length !== days) return null;
  const activeDays = period.points.reduce((sum, point) => sum + point.value, 0);
  return {
    unique: period.total,
    daily: activeDays / days,
    daysPerAccount: period.total ? activeDays / period.total : null,
  };
}

export function trendIntervals(data: TrendPeriod | null, grain: TrendGrain): Interval[] {
  if (!data) return [];
  if (grain !== 'week') return data.points;
  // Weeks end at the selected cutoff. Do not add distinct-account counts together.
  const groups = Math.ceil(data.points.length / 7);
  const output: Interval[] = [];
  if (data.weekly && data.weekly.length !== groups) return [];
  for (let i = 0; i < groups; i++) {
    const end = data.points.length - (groups - 1 - i) * 7;
    const points = data.points.slice(Math.max(0, end - 7), end);
    output.push({
      from: points[0].from, to: points[points.length - 1].to,
      value: data.weekly?.[i] ?? points.reduce((sum, point) => sum + point.value, 0),
    });
  }
  return output;
}

const count = new Intl.NumberFormat('fr-FR');
const usd = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const rate = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1, style: 'percent' });
const shortDate = new Intl.DateTimeFormat('fr-FR', { timeZone: ADMIN_TIME_ZONE, day: 'numeric', month: 'short' });
const clock = new Intl.DateTimeFormat('fr-FR', { timeZone: ADMIN_TIME_ZONE, hour: '2-digit', minute: '2-digit' });
const detailed = adminTimestamp(ADMIN_TIME_ZONE, 'day-offset');

export const isWallet = (key: TrendKey) => key === 'topups' || key === 'charges';
export function trendValue(key: TrendKey, value: number): string {
  return isWallet(key) ? usd.format(value / 100) + ' $' : count.format(value);
}
export function deltaText(value: number, previous: number) {
  if (previous === 0) return value ? 'Nouveau' : '0 %';
  const difference = Math.abs(value - previous) / previous;
  return difference > 0 && difference < .001 ? '< 0,1 %' : rate.format(difference);
}
export function pointCaption(point: Interval, grain: TrendGrain) {
  const start = new Date(point.from);
  if (grain === 'hour') return clock.format(start);
  if (grain === 'day') return shortDate.format(start);
  return shortDate.format(new Date(Math.max(start.getTime(), Date.parse(point.to) - 1)));
}
export function periodCaption(period: Pick<MetricsRange, 'from' | 'to'>, detail = false) {
  const start = new Date(period.from);
  const end = new Date(period.to);
  const formatter = detail ? detailed : shortDate;
  const left = formatter.format(start);
  const right = formatter.format(end);
  if (left === right) return left;
  return left + ' – ' + right;
}

/** Integer steps even for sparse series or a one-cent transaction. */
export function trendScale(maximum: number) {
  const rough = Math.max(1, maximum / 4);
  const order = Math.pow(10, Math.floor(Math.log10(rough)));
  const step = ([1, 2, 2.5, 3, 5, 10].find(n => n * order >= rough && Number.isInteger(n * order)) ?? 10) * order;
  const steps = Math.max(2, Math.ceil(maximum / step));
  return { max: steps * step, ticks: Array.from({ length: steps + 1 }, (_, index) => index * step) };
}

export function trendCsv(key: TrendKey, current: Interval[], previous: Interval[]) {
  const label = trendNames[key] + (isWallet(key) ? ' (USD)' : '');
  const rows = [['Du (UTC)', 'Au exclu (UTC)', label, ...(previous.length ? ['Du précédent (UTC)', 'Au précédent exclu (UTC)', label + ' précédent'] : [])]];
  const fields = (item?: Interval) => item
    ? [item.from, item.to, isWallet(key) ? (item.value / 100).toFixed(2).replace('.', ',') : String(item.value)] : ['', '', ''];
  for (let i = 0; i < Math.max(current.length, previous.length); i++) {
    rows.push([...fields(current[i]), ...(previous.length ? fields(previous[i]) : [])]);
  }
  return '\uFEFF' + rows.map(row => row.join(';')).join('\r\n');
}
