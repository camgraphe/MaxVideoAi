import assert from 'node:assert/strict';
import test from 'node:test';
import { getDb } from '../frontend/src/lib/db';
import { ensureBillingSchema } from '../frontend/src/lib/schema';
import { startDisposablePostgres } from './helpers/disposable-postgres';

test('checkout history filters beyond page one and preserves microseconds and the report cutoff when paging in both directions',async()=>{
  const db=await startDisposablePostgres('admin-checkout');
  const previous=process.env.DATABASE_URL;
  process.env.DATABASE_URL=db.databaseUrl;
  try {
    await ensureBillingSchema();
    const {fetchCheckoutReport}=await import('../frontend/server/checkout-report');
    const {checkoutFilter}=await import('../frontend/server/checkout-report-page');
    await db.pool.query(`
      INSERT INTO checkout_attempts(user_id,ip_hash,amount_cents,mode,outcome,stripe_checkout_session_id,created_at)
      SELECT 'customer-'||n,'fake',700,'hosted',CASE WHEN n%8=0 THEN 'rate_limited' ELSE 'session_created' END,
      'cs_local_'||n,now()-interval '2 hours'+floor(n/3)*interval '1 microsecond' FROM generate_series(1,207) n;
      INSERT INTO app_receipts(user_id,type,stripe_checkout_session_id,amount_cents)
      VALUES ('customer-1','topup','cs_local_1',700);
    `);
    const first=await fetchCheckoutReport('24h');
    assert.equal(first.recent.length,100);
    assert.equal(first.summary.total,207);
    assert.equal(first.paging.previous,null);
    const next=await fetchCheckoutReport('24h',checkoutFilter({cursor:first.paging.next!}));
    const last=await fetchCheckoutReport('24h',checkoutFilter({cursor:next.paging.next!}));
    assert.equal(last.paging.next,null);
    assert.equal(last.paging.until,first.paging.until);
    assert.deepEqual([...first.recent,...next.recent,...last.recent].map(row=>row.id),Array.from({length:207},(_,i)=>207-i));
    const back=await fetchCheckoutReport('24h',checkoutFilter({cursor:last.paging.previous!}));
    assert.deepEqual(back.recent,next.recent);
    const receipt=await fetchCheckoutReport('24h',checkoutFilter({q:'cs_local_1',status:'passed'}));
    assert.equal(receipt.summary.total,207);
    assert.equal(receipt.recent.length,1);
    assert.ok(!receipt.recent[0].canExpireCheckoutSession);
    assert.equal((await fetchCheckoutReport('24h',checkoutFilter({q:'#8',status:'blocked'}))).recent[0].id,8);
    assert.equal((await fetchCheckoutReport('24h',checkoutFilter({q:'%'}))).recent.length,0);
    assert.equal((await fetchCheckoutReport('24h',checkoutFilter({cursor:'bad'}))).recent.length,100);
  } finally {
    await getDb()?.end().catch(()=>undefined);
    await db.cleanup();
    if (previous===undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL=previous;
  }
});
