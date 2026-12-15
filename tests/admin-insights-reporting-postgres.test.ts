import assert from 'node:assert/strict';
import test from 'node:test';
import { getDb } from '../frontend/src/lib/db';
import { ensureBillingSchema } from '../frontend/src/lib/schema';
import { fetchAdminMetricsComparison } from '../frontend/server/admin-metrics/admin-metrics-comparison';
import { fetchAdminMetrics } from '../frontend/server/admin-metrics/admin-metrics-main';
import { buildRevenueBoardRows } from '../frontend/app/(core)/admin/insights/_lib/insights-revenue-helpers';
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
      UPDATE app_receipts SET stripe_checkout_session_id = 'cs_live_legacy_eur',
        original_currency = 'EUR', original_amount_cents = 660,
        metadata = '{"settlement_amount_cents":999}'
        WHERE amount_cents = 600;
      UPDATE app_receipts SET stripe_payment_intent_id = 'pi_live_usd',
        metadata = '{"stripe_livemode":true,"settlement_currency":"USD","settlement_amount_cents":765}'
        WHERE amount_cents = 700;
      UPDATE app_receipts SET stripe_payment_intent_id = 'pi_unknown_settlement'
        WHERE amount_cents = 800;
      UPDATE app_receipts SET metadata = '{"sessionId":"cs_test_historical","settlement_currency":"EUR","settlement_amount_cents":500}'
        WHERE amount_cents = 500;
      INSERT INTO profiles (id, created_at, synced_from_supabase)
        SELECT 'user-' || id, created_at, true FROM app_receipts;
      INSERT INTO app_jobs (job_id, user_id, engine_id, engine_label, duration_sec, prompt, thumb_url, status, created_at)
        VALUES ('job-1', 'customer', 'test-engine', 'Test Engine', 1, '', '', 'completed', '2026-03-28T22:30:00Z'),
               ('job-2', 'customer', 'test-engine', 'Test Engine', 1, '', '', 'completed', '2026-03-29T22:00:00Z'),
               ('job-3', 'other', 'test-engine', 'Test Engine', 1, '', '', 'completed', '2026-03-29T22:30:00Z'),
               ('job-4', 'customer', 'test-engine', 'Test Engine', 1, '', '', 'failed', '2026-03-28T22:30:00Z'),
               ('job-5', 'customer', 'test-engine', 'Test Engine', 1, '', '', 'failed', '2026-03-29T22:30:00Z'),
               ('job-6', 'customer', 'test-engine', 'Test Engine', 1, '', '', 'completed', '2026-03-29T12:00:00Z');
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
    const hourly = await fetchAdminMetricsComparison('24h', { now, registrations, hourly: true, readOnly: true });
    assert.equal(hourly.current.signupsDaily.length, 24);
    assert.equal(hourly.current.signupsDaily[0]?.date, rolling.range.from);
    assert.equal(hourly.current.signupsDaily[0]?.value, 3);
    assert.equal(hourly.current.signupsDaily.reduce((sum, item) => item.value + sum, 0), 6);
    assert.equal(hourly.current.activeAccountsTotal, 1, 'deduplicate people across hours');
    assert.equal(hourly.current.activeAccountsDaily.reduce((sum, item) => item.value + sum, 0), 3);
    assert.equal(hourly.current.topupsDaily.reduce((sum, item) => item.amountCents + sum, 0), 3000);
    assert.equal(hourly.previous.topupsDaily.reduce((sum, item) => item.amountCents + sum, 0), 500);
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
    assert.equal(rollingComparison.current.activeAccountsTotal, 1);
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
    assert.equal(calendarComparison.previousRange.to, '2026-03-27T23:30:00.000Z');
    assert.deepEqual(calendarComparison.previous.topupsDaily, [
      { date: '2026-03-26T23:00:00.000Z', count: 2, amountCents: 300 },
      { date: '2026-03-27T23:00:00.000Z', count: 0, amountCents: 0 },
    ]);
    assert.deepEqual(calendarComparison.current.activeAccountsDaily.map(point => point.value), [1, 1]);
    assert.equal(calendarComparison.current.activeAccountsTotal, 1, 'one account can generate on both days');
    assert.deepEqual(calendarComparison.current.activeAccountsByWeek, [1]);
    assert.deepEqual(calendarComparison.current.stripePayments, [
      { currency: 'EUR', count: 1, amountCents: 660 },
      { currency: 'USD', count: 1, amountCents: 765 },
    ]);
    assert.equal(calendarComparison.current.stripePaymentsMissingAmount, 1);
    assert.deepEqual(rollingComparison.current.stripePayments, calendarComparison.current.stripePayments);
    assert.equal(calendar.health.failedRenders30d, 0);

    const unavailable = await fetchAdminMetrics('24h', { now, registrations: Promise.resolve(null) });
    assert.deepEqual(unavailable.timeseries.signupsDaily, []);
    assert.equal(unavailable.totals.totalAccounts, null);
    assert.equal(unavailable.funnels.signupToTopUpConversion, null);
    assert.deepEqual(unavailable.timeseries.topupsDaily, rolling.timeseries.topupsDaily);

    await db.pool.query(`
      INSERT INTO app_receipts (user_id, type, amount_cents, created_at, metadata)
      VALUES ('customer', 'topup', 5000, '2026-03-29T13:00:00Z', '{"reason":"manual_admin_topup"}')
    `);
    const [externalOnly, allTopups] = await Promise.all([
      fetchAdminMetricsComparison('24h', { now, registrations, excludeManualAdminTopups: true }),
      fetchAdminMetricsComparison('24h', { now, registrations }),
    ]);
    assert.deepEqual(externalOnly.current.topupsDaily, [{ date: rolling.range.to, count: 5, amountCents: 3000 }]);
    assert.deepEqual(allTopups.current.topupsDaily, [{ date: rolling.range.to, count: 6, amountCents: 8000 }]);
    assert.deepEqual(allTopups.current.stripePayments, externalOnly.current.stripePayments);

    await db.pool.query(`
      INSERT INTO app_receipts (user_id, type, amount_cents, created_at) VALUES
        ('expired', 'topup', 100, '2026-01-02T00:00:00Z'),
        ('already-active', 'topup', 100, '2026-01-02T00:00:00Z'),
        ('still-in-window', 'topup', 100, '2026-03-29T11:00:00Z'),
        ('after-report-cutoff', 'topup', 100, '2026-03-30T00:00:00Z');
      INSERT INTO app_jobs (job_id, user_id, engine_id, engine_label, duration_sec, prompt, thumb_url, status, created_at)
        VALUES ('first-before-topup','already-active','test-engine','Test Engine',1,'','','completed','2026-01-01T22:00:00Z');
    `);
    const activation = await fetchAdminMetrics('24h', { now, registrations });
    assert.equal(activation.funnels.missedActivationWithin30dUsers, 1);
    assert.equal(activation.funnels.totalTopupUsers, 4, 'the report cohort ends at its cutoff');
    await db.pool.query(`
      INSERT INTO app_jobs (job_id, user_id, engine_id, engine_label, duration_sec, prompt, thumb_url, status, created_at)
        VALUES ('after-trial','already-active','test-engine','Test Engine',1,'','','completed','2026-01-03T22:00:00Z');
    `);
    const afterTrial=await fetchAdminMetrics('24h',{now,registrations});
    assert.equal(afterTrial.funnels.convertedWithin30dUsers,activation.funnels.convertedWithin30dUsers+1);
    assert.equal(afterTrial.funnels.missedActivationWithin30dUsers,1);

    await db.pool.query('ALTER TABLE app_jobs RENAME COLUMN payment_status TO unavailable_payment_status');
    const healthUnavailable = await fetchAdminMetrics('24h', { now, registrations });
    assert.equal(healthUnavailable.health.available, false);

    await db.pool.query('ALTER TABLE app_jobs RENAME TO unavailable_jobs');
    const jobsUnavailable = await fetchAdminMetricsComparison('24h', { now, registrations });
    assert.equal(jobsUnavailable.current.activeAccountsTotal, null);
    assert.deepEqual(jobsUnavailable.current.activeAccountsDaily, []);
    assert.equal(jobsUnavailable.walletAvailable, true);
    assert.equal(buildRevenueBoardRows(jobsUnavailable).find(row => row.label === 'Active accounts')?.current, 'Unavailable');

    await db.pool.query('ALTER TABLE app_receipts RENAME TO unavailable_receipts');
    const receiptsUnavailable = await fetchAdminMetricsComparison('24h', { now, registrations });
    assert.equal(receiptsUnavailable.walletAvailable, false);
    assert.deepEqual(receiptsUnavailable.current.topupsDaily, []);
    assert.equal(buildRevenueBoardRows(receiptsUnavailable).find(row => row.label === 'Wallet top-ups')?.current, 'Unavailable');
    assert.equal(receiptsUnavailable.registrationsAvailable, true);
  } finally {
    await getDb().end().catch(() => undefined);
    await db.cleanup();
    if (previousDatabase === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabase;
  }
});
