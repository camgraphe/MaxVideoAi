import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createPaidGenerationTestSchema, startDisposablePostgres } from './helpers/disposable-postgres';
import { getDb } from '../frontend/src/lib/db';
import { computeBillingProductSnapshot, invalidateBillingProductsCache } from '../frontend/src/lib/billing-products';
import { PHOTO_REMOVAL } from '../frontend/src/server/tools/background-image-source';
import {
  createAtomicInitialBackgroundRemovalJob, recordBackgroundRemovalRefundReceipt, type PendingBackgroundRemovalReceipt,
} from '../frontend/src/server/tools/background-removal-job-persistence';
import { completeBackgroundRemoval } from '../frontend/src/server/tools/background-removal-complete';

test('cutout confirmation, output and refund are single-use across both kinds', { timeout: 120_000 }, async t => {
  const db = await startDisposablePostgres('background-removal');
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = db.databaseUrl;
  t.after(async () => {
    invalidateBillingProductsCache();
    await getDb().end();
    if (previous) process.env.DATABASE_URL = previous;
    else delete process.env.DATABASE_URL;
    await db.cleanup();
  });
  await createPaidGenerationTestSchema(db.pool);
  await db.pool.query(`
    CREATE TABLE app_billing_products (
      product_key text PRIMARY KEY, surface text, label text, currency text, unit_kind text, unit_price_cents int,
      active boolean, metadata jsonb, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
    );
    CREATE TABLE job_outputs (
      id text PRIMARY KEY, job_id text, user_id text, kind text, url text, storage_url text, thumb_url text, preview_url text,
      mime_type text, width int, height int, duration_sec int, position int, status text, metadata jsonb, updated_at timestamptz,
      UNIQUE(job_id,kind,position)
    );
    INSERT INTO app_receipts (user_id,type,amount_cents,currency) VALUES ('alice','topup',1000,'USD');
  `);
  const seed = await readFile('neon/migrations/115_background_removal_image.sql', 'utf8');
  await db.pool.query(seed);
  invalidateBillingProductsCache();
  const price = await computeBillingProductSnapshot({productKey:PHOTO_REMOVAL.productKey,engineId:PHOTO_REMOVAL.engineId,quantity:1});
  assert.equal(price.totalCents, 5);
  assert.equal(price.currency, 'USD');
  await db.pool.query('UPDATE app_billing_products SET unit_price_cents = 8');
  await db.pool.query(seed);
  assert.deepEqual((await db.pool.query('SELECT unit_price_cents FROM app_billing_products')).rows, [{unit_price_cents:8}]);

  for (const kind of ['image','video'] as const) {
    const photo = kind === 'image';
    const base = {
      userId: 'alice', jobId: 'tool_background_removal_' + kind, description: 'cutout',
      amountCents: photo ? 5 : 100, currency: 'USD', billingProductKey: photo ? PHOTO_REMOVAL.productKey : 'background-removal-video-v3',
      pricingSnapshotJson: JSON.stringify(price), applicationFeeCents: null, vendorAccountId: null,
      engineId: photo ? PHOTO_REMOVAL.engineId : 'bria-video-background-removal-v3' as const,
      engineLabel: 'cutout', durationSec: photo ? 0 : 10, promptSummary:'cutout', settingsSnapshotJson:'{}', preferredCurrency:'usd' as const,
    };
    const receipt: PendingBackgroundRemovalReceipt = { ...base, snapshot:price, surface:'background-removal' };
    const fail = (entry = receipt) => recordBackgroundRemovalRefundReceipt(entry, 'cutout refund', true, { message:'failed',providerJobId:'test' });
    const attempts = await Promise.allSettled(Array.from({length:8}, () => createAtomicInitialBackgroundRemovalJob(base)));
    assert.equal(attempts.filter(result => result.status === 'fulfilled').length,1, JSON.stringify(attempts));
    for (const result of attempts) if (result.status === 'rejected') assert.equal(result.reason.code,'quote_already_used');
    assert.equal(await fail({...receipt,userId:'bob'}), false);
    await db.pool.query(`
      CREATE OR REPLACE FUNCTION reject_refund() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.type = 'refund' THEN RAISE EXCEPTION 'test refund outage'; END IF; RETURN NEW; END $$;
      CREATE TRIGGER reject_refund BEFORE INSERT ON app_receipts FOR EACH ROW EXECUTE FUNCTION reject_refund()
    `);
    await assert.rejects(fail(), /test refund outage/);
    const status = async (id:string) => (await db.pool.query('SELECT status, payment_status FROM app_jobs WHERE job_id = $1',[id])).rows[0];
    assert.deepEqual(await status(base.jobId), { status:'pending', payment_status:'paid_wallet' });
    await db.pool.query('DROP TRIGGER reject_refund ON app_receipts');
    const refunds = await Promise.all(Array.from({length:8}, () => fail()));
    assert.equal(refunds.filter(Boolean).length,1);
    assert.deepEqual(await status(base.jobId), { status:'failed', payment_status:'refunded_wallet' });
    const charges = await db.pool.query('SELECT type,amount_cents FROM app_receipts WHERE job_id=$1 ORDER BY type',[base.jobId]);
    assert.deepEqual(charges.rows, [{type:'charge',amount_cents:base.amountCents},{type:'refund',amount_cents:base.amountCents}]);
    await assert.rejects(createAtomicInitialBackgroundRemovalJob(base), {code:'quote_already_used'});

    const jobId = base.jobId + '_deliver';
    await createAtomicInitialBackgroundRemovalJob({...base,jobId});
    const url = 'https://storage.example/' + (photo ? 'cutout.png' : 'cutout.webm');
    const thumbUrl = 'https://storage.example/thumb.webp';
    const mimeType = photo ? 'image/png' : 'video/webm';
    const deliver = () => completeBackgroundRemoval({
      userId:'alice',jobId,providerJobId:'test',providerCostUsd:null,metadata:{},
      output:{url,mimeType,thumbUrl,width:640,height:360,durationSec:photo ? null : 10},
    },async () => ({ publicId:'saved' }));
    await db.pool.query("ALTER TABLE job_outputs ADD CONSTRAINT invalid_output CHECK (user_id <> 'alice') NOT VALID");
    await assert.rejects(deliver(),/invalid_output/);
    assert.deepEqual(await status(jobId), { status:'pending', payment_status:'paid_wallet' });
    await db.pool.query('ALTER TABLE job_outputs DROP CONSTRAINT invalid_output');
    const saved = await deliver();
    assert.equal(saved.assetId,'saved');
    assert.equal(await fail({...receipt,jobId}), false);
    assert.deepEqual(await status(jobId), { status:'completed', payment_status:'paid_wallet' });
    const records = await db.pool.query('SELECT id,kind,url,thumb_url,mime_type FROM job_outputs WHERE job_id=$1',[jobId]);
    assert.deepEqual(records.rows, [{id:saved.outputId,kind,url,thumb_url:thumbUrl,mime_type:mimeType}]);
    await assert.rejects(deliver(),/unavailable/);
  }
});
