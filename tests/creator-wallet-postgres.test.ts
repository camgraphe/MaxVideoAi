import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createQueryExecutor, getDb, withDbTransaction } from '../frontend/src/lib/db';
import { reserveWalletChargeInExecutor } from '../frontend/src/lib/wallet';
import { executePreparedVideoGeneration } from '../frontend/src/server/video-generation/execute-prepared-video-generation';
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
  const reserve = (jobId: string, amountCents: number, engineId?: string, resolution?: string, userId = 'creator') =>
    withDbTransaction((tx) =>
      reserveWalletChargeInExecutor(
        tx,
        {
          userId,
          amountCents,
          jobId,
          videoEngineId: engineId,
          videoOutputResolution: resolution,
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
    assert.equal((await reserve('wrong-model', 1, 'kling-4', '720p')).ok, false);
    assert.equal((await reserve('unspecified', 1)).ok, false);
    for (const [engine, resolution] of [
      ['seedance-2-0-fast', '1080p'], ['seedance-2-0-mini', undefined], ['seedance-2-0-mini', 'auto'],
      ['seedance-2-5', '720p'], ['seedance-2-5-flash', '480p'],
    ]) {
      const denied = await reserve(`excluded-${engine}-${resolution}`, 1, engine, resolution);
      assert.deepEqual(denied, { ok: false, balanceCents: 0 });
    }
    assert.equal((await reserve('someone-else', 1, 'seedance-2-0-fast', '720p', 'other')).ok, false);
    await assert.rejects(
      withDbTransaction(async (tx) => {
        const result = await reserveWalletChargeInExecutor(
          tx,
          {
            userId: 'creator',
            amountCents: 50,
            currency: 'USD',
            description: 'rollback test',
            jobId: 'rolled-back',
            surface: 'video',
            videoEngineId: 'seedance-2-0-fast',
            videoOutputResolution: '720p',
            pricingSnapshotJson: '{}',
            applicationFeeCents: null,
            vendorAccountId: null,
          },
          { preferredCurrency: null },
        );
        assert.ok(result.ok);
        throw new Error('forced rollback');
      }),
      /forced rollback/,
    );
    assert.equal((await getWalletSummary('creator', executor)).creatorBalanceCents, 500);
    const raced = await Promise.all(['one', 'two'].map((job) => reserve(job, 350, 'seedance-2-0-mini', '480p')));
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
    assert.equal((await reserve('mixed', 450, 'seedance-2-0-fast', '720p')).ok, true);
    assert.equal((await getWalletSummary('creator', executor)).balanceCents, 100);
    assert.equal((await reserve('not-eligible', 101, 'seedance-2-5', '720p')).ok, false);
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
    const cash = await reserve('cash-1080p', 100, 'seedance-2-0-fast', '1080p');
    assert.ok(cash.ok);
    assert.deepEqual([cash.balanceCents, cash.remainingCents], [400, 300]);
    assert.deepEqual(await balances(), { first: 0, later: 200 });
    assert.equal((await pg.pool.query('SELECT metadata FROM app_receipts WHERE id=$1', [cash.receiptId])).rows[0].metadata, null);
    await refund('cash-1080p');
    // Two partial refunds using a receipt reference must not turn a mixed charge into cash.
    const partial = await reserve('partial', 260, 'seedance-2-0-fast', '720p');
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
    const scope = { creator_applied_cents: 60, creator_engine: 'seedance-2-0-mini', creator_resolution: '480p' };
    for (const [surface, metadata] of [
      ['tool', scope],
      ['video', { ...scope, creator_resolution: undefined }],
      ['video', { ...scope, creator_resolution: '1080p' }],
      ['video', { ...scope, creator_engine: 'seedance-2-5-flash' }],
      ['video', { ...scope, creator_applied_cents: 50, creator_only: true }],
      ['video', { creator_only: true }],
    ]) {
      await assert.rejects(pg.pool.query(
        `INSERT INTO app_receipts(user_id,type,amount_cents,currency,job_id,surface,metadata)
         VALUES ('creator','charge',60,'USD','misclassified',$1,$2)`, [surface, JSON.stringify(metadata)],
      ), /Invalid restricted creator funding/);
    }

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
              videoOutputResolution: '480p',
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
    // Receipts written before resolution tracking still refund their original lot.
    await pg.pool.query("UPDATE app_receipts SET metadata=metadata-'creator_resolution' WHERE job_id='mini-job' AND type='charge'");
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

test('creator-only video submission charges one eligible reservation and preserves all regular credit', async (t) => {
  const pg = await startDisposablePostgres('creator-exclusive');
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = pg.databaseUrl;
  t.after(async () => {
    await getDb().end();
    if (previous === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = previous;
    await pg.cleanup();
  });
  await createPaidGenerationTestSchema(pg.pool);
  await pg.pool.query(readFileSync('neon/migrations/111_creator_wallet.sql', 'utf8'));
  await pg.pool.query(`CREATE TABLE app_customer_tariff_state (singleton boolean PRIMARY KEY, revision bigint, active boolean);
    INSERT INTO app_customer_tariff_state VALUES (true, 1, false);
    INSERT INTO app_receipts(user_id,type,amount_cents,currency) VALUES ('creator','topup',500,'USD')`);
  await withDbTransaction((tx) => grantCreatorCredits(tx, {
    claimId: 'exclusive', amountCents: 150, userId: 'creator', expiresAt: new Date(Date.now() + 86400000),
  }));
  const providerCalls: string[] = [];
  const submit = (
    jobId: string, resolution: string, creatorCreditsOnly: unknown = true, engineId = 'seedance-2-0-fast',
    paymentMode: 'direct' | 'platform' | 'wallet' = 'wallet',
  ) =>
    executePreparedVideoGeneration({
      body: { creatorCreditsOnly }, userId: 'creator', localKey: null, requestStartedAt: Date.now(), logMetric() {},
      routeContext: { engine: { id: engineId, label: engineId }, isBytePlusV1a: true, jobId,
        mode: 't2v', payment: { mode: paymentMode }, providerKey: 'byteplus_modelark' } as never,
      requestOptions: { prompt: 'test', audioEnabled: false, aspectRatio: '16:9', effectiveResolution: resolution } as never,
      walletReservation: 'reserve',
      adapters: { submitBytePlusGenerateTask: async (request: { jobId: string; effectiveResolution: string }) => {
        assert.equal(request.effectiveResolution, resolution);
        providerCalls.push(request.jobId);
        return { ok: true, body: { ok: true, jobId } };
      } } as never,
      billing: {
        preferredCurrency: 'usd', resolvedCurrencyLower: 'usd', pricing: { totalCents: 100, currency: 'USD' },
        pricingSnapshotJson: '{}', visibility: 'private', indexable: false, paymentMode,
        pendingReceipt: { userId: 'creator', jobId, amountCents: 100, currency: 'USD', description: 'Video',
          snapshot: {}, vendorAccountId: null, applicationFeeCents: null },
        paymentStatus: 'paid_wallet', stripePaymentIntentId: null, stripeChargeId: null,
      } as never,
      effectiveDurationSec: 5, effectiveDurationLabel: '5s', initialImageUrl: null, resolvedFirstFrameUrl: null,
      endImageUrl: null, normalizedReferenceImages: [], videoUrls: [], audioUrls: [], resolvedAudioUrl: null,
      placeholderThumb: '/thumb.svg', falPayload: {} as never, falInputSummary: {} as never,
      // User and UI snapshots have no authority over the actual output resolution.
      settingsSnapshot: { resolution: '480p', creator_engine: 'seedance-2-0-fast' },
    });
  for (const [engineId, resolution] of [['seedance-2-0-fast', '1080p'], ['seedance-2-5', '720p']]) {
    const blocked = await submit('invalid', resolution, true, engineId);
    assert.equal(blocked.status, 422);
    assert.equal(blocked.body.error, 'CREATOR_FUNDING_UNAVAILABLE');
  }
  for (const paymentMode of ['direct', 'platform'] as const) {
    const blocked = await submit('invalid-payment', '480p', true, 'seedance-2-0-mini', paymentMode);
    assert.equal(blocked.status, 422);
    assert.equal(blocked.body.error, 'CREATOR_FUNDING_UNAVAILABLE');
  }
  const results = await Promise.all(['one', 'two'].map((jobId) => submit(jobId, '720p')));
  const insufficient = results.find((result) => result.status === 402);
  assert.deepEqual(insufficient?.body, { ok: false, error: 'INSUFFICIENT_WALLET_FUNDS', requiredCents: 50, balanceCents: 50 });
  assert.equal(providerCalls.length, 1);
  const successful = providerCalls[0];
  await submit(successful, '720p');
  assert.deepEqual(providerCalls, [successful]);
  const executor = createQueryExecutor(pg.pool);
  const after = await getWalletSummary('creator', executor);
  assert.equal(after.balanceCents, 500);
  assert.equal(after.creatorBalanceCents, 50);
  assert.deepEqual((await pg.pool.query("SELECT job_id, metadata FROM app_receipts WHERE type='charge'")).rows,
    [{ job_id: successful, metadata: { creator_engine: 'seedance-2-0-fast', creator_resolution: '720p',
      creator_only: true, creator_applied_cents: 100 } }]);
  assert.deepEqual((await pg.pool.query('SELECT job_id FROM app_jobs')).rows, [{ job_id: successful }]);

  // A restricted receipt without its provisional job must only resume the originally funded configuration.
  await pg.pool.query('DELETE FROM app_jobs WHERE job_id=$1', [successful]);
  for (const [engine, resolution] of [['seedance-2-0-fast', '480p'], ['seedance-2-0-mini', '720p'], ['seedance-2-5', '720p']]) {
    const conflict = await submit(successful, resolution, false, engine);
    assert.equal(conflict.body.error, 'JOB_CHARGE_CONFLICT');
  }
  assert.deepEqual(providerCalls, [successful]);
  assert.equal((await submit(successful, '720p')).body.ok, true);
  assert.deepEqual(providerCalls, [successful, successful]);

  // Only a literal boolean opts in. The ordinary generator can use the creator portion and pay the remainder.
  assert.equal((await submit('ordinary', '480p', 'true')).body.ok, true);
  const ordinary = await getWalletSummary('creator', executor);
  assert.equal(ordinary.balanceCents, 450);
  assert.equal(ordinary.creatorBalanceCents ?? 0, 0);
  await pg.pool.query("DELETE FROM app_jobs WHERE job_id='ordinary'");
  const partialReplay = await submit('ordinary', '480p');
  assert.equal(partialReplay.body.error, 'JOB_CHARGE_CONFLICT');
  assert.deepEqual(providerCalls, [successful, successful, 'ordinary']);
});
