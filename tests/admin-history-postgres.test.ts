import assert from 'node:assert/strict';
import test from 'node:test';
import { getDb } from '../frontend/src/lib/db';
import { ensureBillingSchema } from '../frontend/src/lib/schema';
import { startDisposablePostgres } from './helpers/disposable-postgres';
import { ADMIN_EXCLUDED_USER_IDS } from '../frontend/lib/admin/exclusions';

test('month and activation reports preserve the cutoff and distinguish missing data, internal grants and pre-credit trials',async()=>{
  const db=await startDisposablePostgres('admin-history');
  const previous=process.env.DATABASE_URL;
  process.env.DATABASE_URL=db.databaseUrl;
  try {
    await ensureBillingSchema();
    const {readMonthlyHistory,readActivationHistory}=await import('../frontend/server/admin-metrics/admin-history');
    const {resolveRange}=await import('../frontend/server/admin-metrics/admin-metrics-helpers');
    const range=resolveRange('90d',undefined,new Date('2026-04-04T12:00:00Z'));
    const {pool}=db;
    await pool.query(`INSERT INTO app_jobs(job_id,user_id,engine_id,engine_label,duration_sec,prompt,thumb_url,created_at,status)
      SELECT 'demo_'||n,'customer','x','Name',8,'Test','',stamp,'completed'
      FROM unnest(ARRAY['2026-02-01 11:00Z','2026-02-03 14:36Z','2026-03-31 22:00Z']::timestamptz[]) WITH ORDINALITY t(stamp,n)`);
    await pool.query(`INSERT INTO app_receipts(user_id,type,currency,amount_cents,created_at,metadata) VALUES
      ('customer','topup','USD',150,'2026-02-02 14:36Z',NULL),
      ('customer','charge','USD',53,'2026-03-31 22:00Z',NULL),
      ('customer','charge','USD',100,'2026-03-31 22:01Z','{"reason":"fraud_credit_reversal"}'),
      ('customer','charge','EUR',300,'2026-03-31 22:00Z',NULL),
      ('manual','topup','USD',300,'2026-03-31 22:00Z','{"reason":"manual_admin_topup"}'),
      ('recent','topup','USD',200,'2026-03-31 22:00Z',NULL),
      ('beyond','topup','USD',400,'2026-04-04 12:00Z',NULL),
      ($1,'topup','USD',700,'2026-03-31 22:00Z',NULL)`,[ADMIN_EXCLUDED_USER_IDS[0]]);
    const months=await readMonthlyHistory(range.to,true);
    assert.equal(months.length,12);
    assert.equal(months[0].start,'2026-03-31T22:00:00.000Z');
    assert.equal(months[0].charges,53);
    assert.equal(months[0].topups,200);
    assert.equal(months[0].active,1);
    assert.equal(months[1].charges,0);
    assert.equal(months[2].active,1);
    assert.equal(months[2].renders,2);
    const activation=await readActivationHistory(range,true);
    assert.equal(activation.usage?.payers,2);
    assert.equal(activation.usage?.mature,1);
    assert.equal(activation.usage?.matureConverted,1);
    assert.equal(activation.usage?.averageDays,1);
    assert.equal(activation.usage?.avgRenders,1);
    assert.equal(activation.top?.[0].charges,53);
    const inc=await readMonthlyHistory(range.to,false);
    assert.equal(inc[0].topups,1200);
    await pool.query('ALTER TABLE app_receipts RENAME TO inaccessible_receipts');
    const partial=await readMonthlyHistory(range.to,false);
    assert.equal(partial[0].charges,null);
    assert.equal(partial[0].active,1);
  } finally {
    await getDb()?.end().catch(()=>undefined);
    await db.cleanup();
    if (previous===undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL=previous;
  }
});
