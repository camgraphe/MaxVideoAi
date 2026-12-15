import assert from 'node:assert/strict';
import test from 'node:test';
import { getDb } from '../frontend/src/lib/db';
import { ensureBillingSchema } from '../frontend/src/lib/schema';
import { startDisposablePostgres } from './helpers/disposable-postgres';
import { summarizeWalletFlow } from '../frontend/app/(core)/admin/insights/_lib/insights-series-helpers';

test('admin render spending excludes payment-credit reversals while wallet balance retains every debit', async () => {
  const db = await startDisposablePostgres('admin-credit-reversal');
  const previousDatabase = process.env.DATABASE_URL;
  const previousServiceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.DATABASE_URL = db.databaseUrl;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    const now = new Date();
    const currentReceiptTime = new Date(now.getTime() - 6 * 3_600_000).toISOString();
    const previousReceiptTime = new Date(now.getTime() - 36 * 3_600_000).toISOString();
    await ensureBillingSchema();
    await db.pool.query(`CREATE TABLE profiles (
      id text PRIMARY KEY, email text, created_at timestamptz DEFAULT NOW(),
      synced_from_supabase boolean DEFAULT true
    ); INSERT INTO profiles (id, email) VALUES ('customer-1', 'customer@example.test')`);
    await db.pool.query(`INSERT INTO app_receipts (user_id, type, amount_cents, currency, metadata, created_at)
      VALUES ('customer-1', 'topup', 10000, 'USD', NULL, $1),
             ('customer-1', 'charge', 200, 'USD', NULL, $1),
             ('customer-1', 'charge', 100, 'USD', '{}', $1),
             ('customer-1', 'charge', 300, 'USD', '{"reason":"customer_payment_refund_credit_reversal"}', $1),
             ('customer-1', 'charge', 500, 'USD', '{"reason":"fraud_credit_reversal"}', $1),
             ('customer-1', 'charge', 500, 'USD', '{"reason":"erroneous_refund_credit_reversal","original_refund_receipt_id":"synthetic-refund"}', $1),
             ('customer-1', 'refund', 50, 'USD', NULL, $1)`, [currentReceiptTime]);
    const { fetchAdminUserOverview } = await import('../frontend/server/admin-users');
    const { fetchAdminMetrics } = await import('../frontend/server/admin-metrics/admin-metrics-main');
    const { fetchAdminMetricsComparison } = await import('../frontend/server/admin-metrics/admin-metrics-comparison');
    const overview = await fetchAdminUserOverview('customer-1');
    assert.equal(overview.wallet?.balanceCents, 8450);
    // Keep card-funded receipts and other currencies out of USD wallet spending.
    await db.pool.query(`INSERT INTO app_receipts (user_id,type,amount_cents,currency,stripe_charge_id) VALUES
      ('customer-2','topup',1200,'USD',NULL),
      ('customer-2','charge',150,'USD',NULL),
      ('customer-2','charge',450,'USD','ch_test'),
      ('customer-2','charge',999,'EUR','ch_local'),
      ('customer-3','topup',1200,'EUR',NULL)`);
    const second=await fetchAdminUserOverview('customer-2');
    assert.equal(second.wallet?.balanceCents,1050);
    assert.equal(second.wallet?.stats.charge,150);
    assert.equal(second.wallet?.cardStats.charge,450);
    assert.equal(second.wallet?.otherCurrencies,true);
    const third=await fetchAdminUserOverview('customer-3');
    assert.equal(third.wallet?.balanceCents,null);
    assert.equal(third.topups?.[0]?.currency,'EUR');
    assert.equal(third.topups?.[0]?.amountCents,1200);
    await db.pool.query("DELETE FROM app_receipts WHERE user_id IN ('customer-2','customer-3')");
    assert.equal(overview.wallet?.stats.charge, 300);
    assert.equal(overview.wallet?.stats.credit_reversal, 1300);
    assert.equal(overview.wallet?.stats.refund, 50);
    const metrics = await fetchAdminMetrics('24h', { now });
    assert.equal(metrics.totals.allTimeRenderChargesUsd, 3);
    assert.equal(metrics.totals.allTimeNetRenderSpendUsd, 2.5);
    assert.equal(metrics.timeseries.chargesDaily.reduce((sum, row) => sum + row.amountCents, 0), 300);
    assert.equal(metrics.monthly.chargesMonthly.reduce((sum, row) => sum + row.amountCents, 0), 300);
    const comparison = await fetchAdminMetricsComparison('24h', { now });
    assert.equal(comparison.current.chargesDaily.reduce((sum, row) => sum + row.amountCents, 0), 300);
    assert.equal(comparison.current.creditReversalsDaily.reduce((sum, row) => sum + row.amountCents, 0), 1300);
    assert.equal(summarizeWalletFlow(comparison.current).walletBalanceDeltaUsd, 84.5);
    assert.equal((await db.pool.query('SELECT count(*) FROM app_receipts')).rows[0].count, '7');
    await db.pool.query(`INSERT INTO app_receipts (user_id, type, amount_cents, currency, metadata, created_at)
      VALUES ('customer-1', 'topup', 1000, 'USD', NULL, $1),
             ('customer-1', 'charge', 400, 'USD', '{"reason":"fraud_credit_reversal"}', $1)`, [previousReceiptTime]);
    const windows = await fetchAdminMetricsComparison('24h', { now });
    assert.equal(windows.previous.creditReversalsDaily.reduce((sum, row) => sum + row.amountCents, 0), 400);
    assert.equal(summarizeWalletFlow(windows.previous).walletBalanceDeltaUsd, 6);
    const excluded = await fetchAdminMetricsComparison('24h', { now, excludeUserIds: ['customer-1'] });
    assert.equal(excluded.current.creditReversalsDaily.reduce((sum, row) => sum + row.amountCents, 0), 0);
    assert.equal(excluded.previous.creditReversalsDaily.reduce((sum, row) => sum + row.amountCents, 0), 0);

    await db.pool.query(`INSERT INTO app_receipts (user_id, type, amount_cents, currency, stripe_payment_intent_id, metadata, created_at)
      VALUES ('customer-1', 'charge', 900, 'USD', 'pi_direct_card', NULL, $1),
             ('customer-1', 'refund', 100, 'USD', NULL, '{"original_stripe_payment_intent_id":"pi_direct_card"}', $1),
             ('customer-1', 'charge', 700, 'EUR', NULL, '{}', $1)`, [currentReceiptTime]);
    const mixed = await fetchAdminMetricsComparison('24h', { now });
    const { buildRevenueBoardRows } = await import('../frontend/app/(core)/admin/insights/_lib/insights-revenue-helpers');
    const board = new Map(buildRevenueBoardRows(mixed).map(row => [row.label, row]));
    assert.equal(board.get('Gross render charges')?.current, '$12');
    assert.equal(board.get('Net render spend')?.current, '$10.50');
    assert.equal(board.get('Wallet balance delta')?.current, '+$84.50');
    const mixedMetrics = await fetchAdminMetrics('24h', { now });
    assert.equal(mixedMetrics.monthly.chargesMonthly.reduce((sum, row) => sum + row.amountCents, 0), 1200);
    assert.equal(mixedMetrics.totals.allTimeRenderChargesUsd, 12);
  } finally {
    await getDb().end().catch(() => undefined);
    await db.cleanup();
    if (previousDatabase === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabase;
    if (previousServiceRole === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = previousServiceRole;
  }
});
