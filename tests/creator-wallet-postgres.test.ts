import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createQueryExecutor, getDb, withDbTransaction } from '../frontend/src/lib/db';
import { reserveWalletChargeInExecutor } from '../frontend/src/lib/wallet';
import { getWalletSummary } from '../frontend/src/server/wallet-summary';
import { grantCreatorCredits, listCreatorCreditLots } from '../frontend/server/creator-wallet';
import { createPaidGenerationTestSchema, startDisposablePostgres } from './helpers/disposable-postgres';

// A real wallet reservation and real refund receipt exercise the exact trigger used by every provider.
test('restricted grants, mixed reservations and refunds use the Neon ledger atomically', async () => {
  const pg = await startDisposablePostgres('creator-wallet');
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = pg.databaseUrl;
  const executor = createQueryExecutor(pg.pool);
  const days = (n: number) => new Date(Date.now() + n * 86400000);
  const grant = (claimId: string, amountCents: number, daysToExpiry: number, userId = 'creator') =>
    withDbTransaction((tx) =>
      grantCreatorCredits(tx, { claimId, amountCents, userId, expiresAt: days(daysToExpiry) }),
    );
  const reserve = (jobId: string, amountCents: number, engineId?: string, userId = 'creator') =>
    withDbTransaction((tx) =>
      reserveWalletChargeInExecutor(
        tx,
        {
          userId,
          amountCents,
          jobId,
          videoEngineId: engineId,
          currency: 'USD',
          surface: 'video',
          description: 'Video generation',
          pricingSnapshotJson: '{}',
          applicationFeeCents: null,
          vendorAccountId: null,
        },
        { preferredCurrency: null },
      ),
    );
  const refund = (jobId: string) =>
    pg.pool.query(
      `INSERT INTO app_receipts(user_id,type,amount_cents,currency,job_id)
    SELECT user_id,'refund',amount_cents,currency,job_id FROM app_receipts WHERE job_id=$1 AND type='charge' ON CONFLICT DO NOTHING`,
      [jobId],
    );
  try {
    await createPaidGenerationTestSchema(pg.pool);
    await pg.pool.query(readFileSync('neon/migrations/111_creator_wallet.sql', 'utf8'));
    await Promise.all([grant('first', 300, 14), grant('first', 300, 14)]);
    await assert.rejects(grant('first', 300, 14, 'other'), /Conflicting/);
    await assert.rejects(grant('first', 100, 14), /Conflicting/);
    await grant('later', 200, 30);
    assert.equal((await getWalletSummary('creator', executor)).hasCompletedTopUp, false);
    assert.equal((await listCreatorCreditLots(executor, 'creator')).length, 2);
    assert.equal((await reserve('wrong-model', 1, 'kling-4')).ok, false);
    assert.equal((await reserve('unspecified', 1)).ok, false);
    assert.equal((await reserve('someone-else', 1, 'seedance-2-0-fast', 'other')).ok, false);
    await assert.rejects(
      withDbTransaction(async (tx) => {
        await reserveWalletChargeInExecutor(
          tx,
          {
            userId: 'creator',
            amountCents: 50,
            currency: 'USD',
            description: 'rollback test',
            jobId: 'rolled-back',
            surface: 'video',
            videoEngineId: 'seedance-2-0-fast',
            pricingSnapshotJson: '{}',
            applicationFeeCents: null,
            vendorAccountId: null,
          },
          { preferredCurrency: null },
        );
        throw new Error('forced rollback');
      }),
      /forced rollback/,
    );
    assert.equal((await getWalletSummary('creator', executor)).creatorBalanceCents, 500);
    const raced = await Promise.all(['one', 'two'].map((job) => reserve(job, 350, 'seedance-2-0-mini')));
    assert.equal(raced.filter((result) => result.ok).length, 1);
    const spentJob = raced[0].ok ? 'one' : 'two';
    const balances = async () =>
      Object.fromEntries(
        (await listCreatorCreditLots(executor, 'creator')).map((lot) => [lot.claimId, lot.remainingCents]),
      );
    assert.deepEqual(await balances(), { first: 0, later: 150 });
    await pg.pool.query(
      "INSERT INTO app_receipts(user_id,type,amount_cents,currency) VALUES ('creator','topup',400,'USD')",
    );
    assert.equal((await reserve('mixed', 450, 'seedance-2-0-fast')).ok, true);
    assert.equal((await getWalletSummary('creator', executor)).balanceCents, 100);
    assert.equal((await reserve('not-eligible', 101, 'seedance-2-5')).ok, false);
    // Move the deadline back on the disposable fixture, then refund both jobs, including a replay.
    await pg.pool.query(
      "UPDATE app_receipts SET metadata=jsonb_set(metadata,'{creator_expires_at}',to_jsonb(now()-interval '1 second')) WHERE metadata->>'creator_issue'='first'",
    );
    await Promise.all([refund(spentJob), refund(spentJob)]);
    assert.deepEqual(await balances(), { first: 0, later: 50 });
    await refund('mixed');
    assert.deepEqual(await balances(), { first: 0, later: 200 });
    const summary = await getWalletSummary('creator', executor);
    assert.equal(summary.balanceCents, 400);
    assert.equal(summary.creatorBalanceCents, 200);
    // Two partial refunds using a receipt reference must not turn a mixed charge into cash.
    const partial = await reserve('partial', 260, 'seedance-2-0-fast');
    assert.ok(partial.ok);
    const refundPart = (cents: number) =>
      pg.pool.query(
        `INSERT INTO app_receipts(user_id,type,amount_cents,currency,metadata)
      VALUES ('creator','refund',$1,'USD',jsonb_build_object('original_receipt_id',$2::text))`,
        [cents, partial.receiptId],
      );
    for (const [owner, jobId, receiptId] of [
      ['other', 'partial', partial.receiptId],
      ['creator', 'partial', 'missing-receipt'],
      ['creator', 'wrong-job', partial.receiptId],
    ]) {
      await assert.rejects(pg.pool.query(`INSERT INTO app_receipts(user_id,type,amount_cents,currency,job_id,metadata)
        VALUES ($1,'refund',1,'USD',$2,jsonb_build_object('original_receipt_id',$3::text))`,
      [owner, jobId, receiptId]), /Conflicting creator refund reference/);
    }
    await refundPart(50);
    assert.equal((await getWalletSummary('creator', executor)).balanceCents, 390);
    await refundPart(210);
    assert.equal((await getWalletSummary('creator', executor)).balanceCents, 400);
    assert.deepEqual(await balances(), { first: 0, later: 200 });
    await assert.rejects(refundPart(1), /Invalid creator refund/);
    await assert.rejects(
      pg.pool.query(`INSERT INTO app_receipts(user_id,type,amount_cents,currency,job_id,surface,metadata)
      VALUES ('creator','charge',60,'USD','misclassified','tool','{"creator_applied_cents":60,"creator_engine":"seedance-2-0-mini"}')`),
      /Invalid restricted creator funding/,
    );

    assert.equal(
      (await pg.pool.query("SELECT count(*)::int AS n FROM app_receipts WHERE type='topup'")).rows[0].n,
      1,
    );
  } finally {
    await getDb().end();
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
    await pg.cleanup();
  }
});

// A fresh database with the application's actual bootstrap catches drift in receipt types,
// partial unique indexes, the read view, and provider settlement that mock schemas cannot.
test('creator funding survives billing bootstrap and a real BytePlus failure with admissions closed', async () => {
  const pg = await startDisposablePostgres('cw-bootstrap');
  const previous = process.env.DATABASE_URL;
  const previousFlag = process.env.CREATOR_REWARDS_ENABLED;
  process.env.DATABASE_URL = pg.databaseUrl;
  try {
    const { ensureBillingSchema } = await import('../frontend/src/lib/schema/billing-schema');
    const { ensureBillingReceiptsSchema } = await import(
      '../frontend/src/lib/schema/billing-receipts-schema'
    );
    const { markBytePlusJobFailed } = await import('../frontend/server/byteplus-poll-failure');
    const { enqueueGa4WalletReceipt } = await import('../frontend/server/ga4-wallet-events');
    await ensureBillingSchema();
    const migration = readFileSync('neon/migrations/111_creator_wallet.sql', 'utf8');
    await pg.pool.query(migration);
    await pg.pool.query(migration);
    await ensureBillingReceiptsSchema();
    await pg.pool.query('ALTER TABLE app_jobs ADD COLUMN IF NOT EXISTS mcp_trial_outcome_disposition text');
    const executor = createQueryExecutor(pg.pool);
    await withDbTransaction((tx) =>
      grantCreatorCredits(tx, {
        userId: 'creator',
        claimId: 'approved',
        amountCents: 300,
        expiresAt: new Date(Date.now() + 86400000),
      }),
    );
    const grantId = (await pg.pool.query("SELECT id FROM app_receipts WHERE type='discount'")).rows[0].id;
    // The GA4 outbox is absent: the genuine producer must ignore this receipt before enqueueing.
    await enqueueGa4WalletReceipt(executor, grantId);
    process.env.CREATOR_REWARDS_ENABLED = '0';
    const before = await getWalletSummary('creator', executor);
    assert.equal(before.creatorBalanceCents, 300);
    assert.equal(before.hasCompletedTopUp, false);
    assert.ok(Date.parse(before.nextCreatorExpiry ?? '') > Date.now());
    assert.ok(
      (
        await withDbTransaction((tx) =>
          reserveWalletChargeInExecutor(
            tx,
            {
              userId: 'creator',
              amountCents: 120,
              currency: 'USD',
              jobId: 'mini-job',
              surface: 'video',
              videoEngineId: 'seedance-2-0-mini',
              description: 'Mini charge',
              pricingSnapshotJson: '{}',
              applicationFeeCents: null,
              vendorAccountId: null,
            },
            { preferredCurrency: null },
          ),
        )
      ).ok,
    );
    const job = (
      await pg.pool
        .query(`INSERT INTO app_jobs(job_id,user_id,engine_id,engine_label,duration_sec,prompt,thumb_url,provider,status,payment_status,final_price_cents)
      VALUES ('mini-job','creator','seedance-2-0-mini','Mini',5,'fixture','','byteplus','running','paid_wallet',120) RETURNING *`)
    ).rows[0];
    await markBytePlusJobFailed(job, 'Provider refused fixture', 'failed');
    await markBytePlusJobFailed(job, 'Duplicate refusal', 'failed');
    const after = await getWalletSummary('creator', executor);
    assert.deepEqual(after, before);
    const refunds = await pg.pool.query(
      "SELECT amount_cents, metadata->>'creator_applied_cents' AS restricted FROM app_receipts WHERE type='refund'",
    );
    assert.deepEqual(refunds.rows, [{ amount_cents: 120, restricted: '120' }]);
    assert.equal(
      (await pg.pool.query("SELECT payment_status FROM app_jobs WHERE job_id='mini-job'")).rows[0]
        .payment_status,
      'refunded_wallet',
    );
  } finally {
    await getDb().end();
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
    if (previousFlag === undefined) delete process.env.CREATOR_REWARDS_ENABLED;
    else process.env.CREATOR_REWARDS_ENABLED = previousFlag;
    await pg.cleanup();
  }
});
