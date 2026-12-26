import assert from 'node:assert/strict';
import test from 'node:test';
import { activeAccountStats, overviewTrends, trendIntervals, trendCsv, trendScale, deltaText, trendValue } from '../frontend/lib/admin/overview-trends';
import { buildMetricsBuckets, resolveRange } from '../frontend/server/admin-metrics/admin-metrics-helpers';

test('daily and rolling hourly buckets cover the real number of hours in Madrid', () => {
  for (const [cutoff, hours] of [['2026-03-29T21:59:59Z', 23], ['2026-10-25T22:59:59Z', 25]] as const) {
    const today = resolveRange('today', undefined, new Date(cutoff));
    assert.equal(buildMetricsBuckets(today, true).length, hours);
    const rolling = resolveRange('24h', undefined, new Date(cutoff));
    const buckets = buildMetricsBuckets(rolling, true);
    assert.equal(buckets.length, 24);
    assert.equal(buckets[0], rolling.from);
    assert.equal(new Set(buckets).size, 24);
  }
  assert.equal(buildMetricsBuckets(resolveRange('today', undefined, new Date('2026-02-01T23:00:00Z')), true).length, 0);
});

test('weeks align on the right, with distinct counts used for active accounts', () => {
  const points = Array.from({ length: 16 }, (_, i) => ({ from: String(i), to: String(i + 1), value: 3 }));
  assert.deepEqual(trendIntervals({ points, total: 48 }, 'week').map(point => point.value), [6, 21, 21]);
  const active = trendIntervals({ points, total: 9, weekly: [4, 7, 6] }, 'week');
  assert.deepEqual(active.map(point => point.value), [4, 7, 6]);
  assert.equal(active[0].from, '0');
  assert.equal(active.at(-1)?.to, '16');
  assert.deepEqual(trendIntervals({ points, total: 9, weekly: [] }, 'week'), []);
  assert.ok(overviewTrends(null).every(series => series.current === null && series.previous === null));
});

test('money is rounded only for display and CSV preserves cents, missing intervals and scope', () => {
  assert.match(trendValue('topups', 105), /1,05/);
  const csv = trendCsv('charges', [{ from: 'a', to: 'b', value: 101 }], [{ from: 'c', to: 'd', value: 2 }, { from: 'd', to: 'e', value: 0 }]);
  assert.match(csv, /Débits bruts \(USD\)/);
  assert.match(csv, /a;b;1,01;c;d;0,02/);
  assert.match(csv, /;;;d;e;0,00/);
  assert.equal(deltaText(5, 0), 'Nouveau');
  assert.match(deltaText(0, 0), /^0/);
  for (const max of [0, 1, 2, 3, 4, 5, 10, 70, 72189]) {
    const scale = trendScale(max);
    assert.ok(scale.max > 0 && scale.max >= max && scale.ticks.length <= 5 && scale.ticks.every(Number.isInteger));
  }
});

test('active accounts can fall while daily activity rises, independently of chart grouping', () => {
  function series(total: number, days: number[]) {
    return { total, points: days.map((value, i) => ({ from: String(i), to: String(i + 1), value })), weekly: [1, 2, 3, 4, 5] };
  }
  const current = activeAccountStats(series(80, [...Array(29).fill(10), 11]), 30)!;
  const previous = activeAccountStats(series(100, [...Array(29).fill(9), 8]), 30)!;
  assert.equal(current.unique, 80);
  assert.equal(current.daily, 301 / 30);
  assert.equal(current.daysPerAccount, 301 / 80);
  assert.equal(previous.daysPerAccount, 269 / 100);
  assert.match(deltaText(current.unique, previous.unique), /^20/);
  assert.match(deltaText(current.daily, previous.daily), /^11,9/);
  assert.ok(current.daily > previous.daily && current.unique < previous.unique);
  assert.deepEqual(activeAccountStats(series(3, [0, 3, 0]), 3), { unique: 3, daily: 1, daysPerAccount: 1 });
  assert.deepEqual(activeAccountStats(series(0, [0, 0]), 2), { unique: 0, daily: 0, daysPerAccount: null });
  assert.equal(activeAccountStats(null, 30), null);
  assert.equal(activeAccountStats(series(2, [1, 2]), 1), null);
  assert.equal(activeAccountStats(series(2, [1, 2]), 7), null);
});
