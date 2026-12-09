import assert from 'node:assert/strict';
import test from 'node:test';
import { getDb } from '../frontend/src/lib/db';
import { ensureBillingSchema } from '../frontend/src/lib/schema';
import { fetchAdminMetricsComparison } from '../frontend/server/admin-metrics/admin-metrics-comparison';
import { fetchAdminMetrics } from '../frontend/server/admin-metrics/admin-metrics-main';
import { startDisposablePostgres } from './helpers/disposable-postgres';

test('Insights shares rolling 24-hour bounds and Madrid calendar days across its metrics', async () => {
  const db = await startDisposablePostgres('admin-insights-reporting');
  const previousDatabase = process.env.DATABASE_URL;
  process.env.DATABASE_URL = db.databaseUrl;
  try {
    await db.pool.query("ALTER DATABASE postgres SET timezone TO 'America/New_York'");
    await ensureBillingSchema();
    await db.pool.query(`
      CREATE TABLE profiles (id text PRIMARY KEY, created_at timestamptz, synced_from_supabase boolean);
      INSERT INTO app_receipts (user_id, type, amount_cents, created_at) VALUES
        ('customer', 'topup', 100, '2026-03-27T22:29:59.999Z'),
        ('customer', 'topup', 200, '2026-03-27T22:30:00Z'),
        ('customer', 'topup', 300, '2026-03-28T22:29:59.999Z'),
        ('customer', 'topup', 400, '2026-03-28T22:30:00Z'),
        ('customer', 'topup', 500, '2026-03-28T22:59:59.999Z'),
        ('customer', 'topup', 600, '2026-03-28T23:00:00Z'),
        ('customer', 'topup', 700, '2026-03-29T21:59:59.999Z'),
        ('customer', 'topup', 800, '2026-03-29T22:00:00Z'),
        ('customer', 'topup', 900, '2026-03-29T22:30:00Z');
      INSERT INTO profiles (id, created_at, synced_from_supabase)
        SELECT 'user-' || id, created_at, true FROM app_receipts;
      INSERT INTO app_jobs (job_id, user_id, engine_id, engine_label, duration_sec, prompt, thumb_url, status, created_at)
        VALUES ('job-1', 'customer', 'test-engine', 'Test Engine', 1, '', '', 'completed', '2026-03-28T22:30:00Z'),
               ('job-2', 'customer', 'test-engine', 'Test Engine', 1, '', '', 'completed', '2026-03-29T22:00:00Z'),
               ('job-3', 'other', 'test-engine', 'Test Engine', 1, '', '', 'completed', '2026-03-29T22:30:00Z'),
               ('job-4', 'customer', 'test-engine', 'Test Engine', 1, '', '', 'failed', '2026-03-28T22:30:00Z'),
               ('job-5', 'customer', 'test-engine', 'Test Engine', 1, '', '', 'failed', '2026-03-29T22:30:00Z');
    `);
    const now = new Date('2026-03-29T22:30:00Z');
    const registrations = Promise.resolve([
      { id: 'outside', created_at: '2026-03-28T22:29:59.999Z' },
      { id: 'first', created_at: '2026-03-28T22:30:00.000Z' },
      { id: 'second', created_at: '2026-03-28T22:59:59.999Z' },
      { id: 'third', created_at: '2026-03-28T23:00:00.000Z' },
      { id: 'customer', created_at: '2026-03-29T21:59:59.998Z', confirmed_at: '2026-03-29T21:59:59.998Z' },
      { id: 'fourth', created_at: '2026-03-29T21:59:59.999Z' },
      { id: 'fifth', created_at: '2026-03-29T22:00:00.000Z' },
      { id: 'after', created_at: '2026-03-29T22:30:00.000Z' },
    ]);
    const [rolling, rollingComparison] = await Promise.all([
      fetchAdminMetrics('24h', { now, registrations }),
      fetchAdminMetricsComparison('24h', { now, registrations }),
    ]);
    assert.equal(rolling.range.from, '2026-03-28T22:30:00.000Z');
    assert.equal(rolling.range.to, '2026-03-29T22:30:00.000Z');
    assert.deepEqual(rollingComparison.range, rolling.range);
    assert.deepEqual(rolling.timeseries.topupsDaily, [
      { date: rolling.range.to, count: 5, amountCents: 3000 },
    ]);
    assert.deepEqual(rollingComparison.current.topupsDaily, rolling.timeseries.topupsDaily);
    assert.deepEqual(rollingComparison.previous.topupsDaily, [
      { date: rolling.range.from, count: 2, amountCents: 500 },
    ]);
    assert.equal(rolling.timeseries.signupsDaily[0]?.value, 6);
    assert.equal(rollingComparison.current.signupsDaily[0]?.value, 6);
    assert.equal(rolling.totals.totalAccounts, 7);
    assert.deepEqual(rolling.monthly.signupsMonthly, [{ date: '2026-02-28T23:00:00.000Z', value: 7 }]);
    assert.deepEqual(rolling.monthly.topupsMonthly, [{ date: '2026-02-28T23:00:00.000Z', count: 8, amountCents: 3600 }]);
    assert.deepEqual(rolling.funnels.signupCohort, { registrations: 6, topups: 1, days: 30, inProgress: true });
    assert.equal(rolling.funnels.signupToTopUpConversion, 1 / 6);
    assert.equal(rolling.timeseries.activeAccountsDaily[0]?.value, 1);
    assert.equal(rollingComparison.current.activeAccountsDaily[0]?.value, 1);
    assert.equal(rolling.health.failedRenders30d, 1);

    const options = { customDays: 2, now, registrations };
    const [calendar, calendarComparison] = await Promise.all([
      fetchAdminMetrics('custom', options),
      fetchAdminMetricsComparison('custom', options),
    ]);
    assert.equal(calendar.range.from, '2026-03-28T23:00:00.000Z');
    assert.deepEqual(calendar.timeseries.topupsDaily, [
      { date: '2026-03-28T23:00:00.000Z', count: 2, amountCents: 1300 },
      { date: '2026-03-29T22:00:00.000Z', count: 1, amountCents: 800 },
    ]);
    assert.deepEqual(calendarComparison.current.topupsDaily, calendar.timeseries.topupsDaily);
    assert.deepEqual(calendarComparison.previous.topupsDaily, [
      { date: '2026-03-26T23:00:00.000Z', count: 2, amountCents: 300 },
      { date: '2026-03-27T23:00:00.000Z', count: 3, amountCents: 1200 },
    ]);
    assert.equal(calendar.health.failedRenders30d, 0);

    const unavailable = await fetchAdminMetrics('24h', { now, registrations: Promise.resolve(null) });
    assert.deepEqual(unavailable.timeseries.signupsDaily, []);
    assert.equal(unavailable.totals.totalAccounts, null);
    assert.equal(unavailable.funnels.signupToTopUpConversion, null);
    assert.deepEqual(unavailable.timeseries.topupsDaily, rolling.timeseries.topupsDaily);
  } finally {
    await getDb().end().catch(() => undefined);
    await db.cleanup();
    if (previousDatabase === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabase;
  }
});
