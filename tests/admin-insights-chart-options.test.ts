import assert from 'node:assert/strict';
import test from 'node:test';
import { formatAdminReportingTime } from '../frontend/lib/admin/reporting-window';
import { buildEmptyMetrics, resolveRange } from '../frontend/server/admin-metrics/admin-metrics-helpers';
import { aggregateChartPoints, chartLabelIndices } from '../frontend/app/(core)/admin/insights/_lib/insights-chart-model';
import { formatDay, formatMonth } from '../frontend/app/(core)/admin/insights/_lib/insights-formatters';
import { buildInsightsHref, resolveComparison, resolveCustomDays, resolveFocusParam, resolveGranularity } from '../frontend/app/(core)/admin/insights/_lib/insights-navigation';
import { buildRecentLedgerRows } from '../frontend/app/(core)/admin/insights/_lib/insights-revenue-helpers';
import type { ChartPoint } from '../frontend/app/(core)/admin/insights/_lib/insights-types';

test('custom insights periods remain bounded before they reach metric queries', () => {
  assert.equal(resolveCustomDays('45'), 45);
  for (const value of ['1', '91', '45.5', '45days', '-7', '999999']) {
    assert.equal(resolveCustomDays(value), 30, value);
  }
  assert.equal(resolveRange('custom', 45).days, 45);
  assert.equal(resolveRange('custom', 999).days, 30);
  assert.equal(resolveRange('7d', 45).days, 7);
});

test('chart labels stay within the series for empty, single and two-point charts', () => {
  for (const limit of [3, 5, 8]) {
    assert.deepEqual(chartLabelIndices(0, limit), []);
    assert.deepEqual(chartLabelIndices(1, limit), [0]);
    assert.deepEqual(chartLabelIndices(2, limit), [0, 1]);
  }
});

test('7-day totals preserve counts and alignment including a partial final bucket', () => {
  const points: ChartPoint[] = Array.from({ length: 16 }, (_, index) => ({
    date: `2026-09-${String(index + 1).padStart(2, '0')}`,
    label: `Sep ${index + 1}`,
    value: index + 1,
  }));
  const groups = aggregateChartPoints(points, 'weekly');
  assert.deepEqual(groups.map((point) => point.value), [3, 42, 91]);
  assert.deepEqual(groups.map((point) => point.date), [points[1].date, points[8].date, points[15].date]);
  assert.deepEqual(groups.map((point) => point.bucketDays), [2, 7, 7]);
  assert.equal(groups.reduce((sum, point) => sum + point.value, 0), points.reduce((sum, point) => sum + point.value, 0));
  assert.deepEqual(aggregateChartPoints(points, 'weekly', [1, 3, 2]).map(point => point.value), [1, 3, 2]);
  assert.equal(aggregateChartPoints(points, 'daily'), points);
  assert.deepEqual(chartLabelIndices(30), [0, 7, 15, 22, 29]);
  assert.deepEqual(chartLabelIndices(30, 3), [0, 15, 29]);
});

test('Insights labels Madrid calendar buckets across the end of summer time', () => {
  const range = resolveRange('custom', 2, new Date('2026-10-25T23:30:00Z'));
  const ledger = buildRecentLedgerRows(buildEmptyMetrics(range).timeseries);
  assert.deepEqual(ledger.map((row) => row.date), [
    '2026-10-25T23:00:00.000Z',
    '2026-10-24T22:00:00.000Z',
  ]);
  assert.deepEqual(ledger.map((row) => formatDay(row.date)), ['Oct 26', 'Oct 25']);
  assert.equal(formatMonth('2026-03-31T22:00:00Z'), 'Apr 2026');
  assert.equal(formatAdminReportingTime(range.to), '26 Oct, 00:30');
});

test('chart choices survive metric and period navigation', () => {
  const automatic = buildInsightsHref({ range: '24h', excludeAdmin: true });
  assert.equal(new URL(automatic, 'https://maxvideoai.com').searchParams.has('focus'), false);
  assert.equal(resolveFocusParam(undefined), undefined);
  assert.equal(resolveFocusParam('unknown'), undefined);
  assert.equal(resolveFocusParam(['active', 'signups']), 'signups');
  const signups = buildInsightsHref({ range: '24h', excludeAdmin: true, focus: 'signups' });
  assert.equal(new URL(signups, 'https://maxvideoai.com').searchParams.get('focus'), 'signups');
  const href = buildInsightsHref({
    range: 'custom', days: 45, excludeAdmin: true, focus: 'charges', grain: 'weekly', compare: false,
  });
  const params = new URL(href, 'https://maxvideoai.com').searchParams;
  assert.equal(params.get('days'), '45');
  assert.equal(params.get('grain'), 'weekly');
  assert.equal(params.get('compare'), '0');
  assert.equal(resolveGranularity(params.get('grain') ?? undefined), 'weekly');
  assert.equal(resolveComparison(params.get('compare') ?? undefined), false);
  assert.equal(params.get('focus'), 'charges');
  assert.equal(params.get('excludeAdmin'), '1');
});
test('a grouped signup point opens every day in its bucket and preserves the report cutoff', () => {
  const grouped = aggregateChartPoints([
    {
      date: '2026-03-28T23:00:00.000Z', label: 'Mar 29', value: 17,
      registrationWindow: { from: '2026-03-28T23:00:00.000Z', to: '2026-03-29T22:00:00.000Z' },
    },
    {
      date: '2026-03-29T22:00:00.000Z', label: 'Mar 30', value: 7,
      registrationWindow: { from: '2026-03-29T22:00:00.000Z', to: '2026-03-30T09:00:00.000Z' },
    },
  ], 'weekly');
  assert.deepEqual(grouped[0].registrationWindow, {
    from: '2026-03-28T23:00:00.000Z',
    to: '2026-03-30T09:00:00.000Z',
  });
  assert.equal(grouped[0].value, 24);
});
