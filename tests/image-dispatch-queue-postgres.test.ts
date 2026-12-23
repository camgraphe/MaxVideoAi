import assert from 'node:assert/strict';
import test from 'node:test';
import { getDb, withDbTransaction } from '../frontend/src/lib/db';
import { createPaidGenerationTestSchema, startDisposablePostgres } from './helpers/disposable-postgres';
import { ImageQueueFull, planImageDispatch, requestImageSlot, runWithImageQueue } from '../frontend/src/server/images/image-dispatch-queue';
import { createAtomicInitialImageJob } from '../frontend/src/server/images/image-initial-job';
import { getKnownGenerationFailureMessage, localizeGenerationRefundDescription } from '../frontend/lib/generation-failure-messages';
import { imageQueueCopy } from '../frontend/lib/image-queue-messages';

const engineId = 'nano-banana-3';

test('FIFO, pressure cooldown, per-account isolation and a hard pre-charge limit', async () => {
  let state = {};
  const plan = (id: string, now: number, owner = 'a', nano3 = true, limitedAt: number | null = null) => {
    const next = planImageDispatch({ state, now, limitedAt, nano3, ticket: { id, owner, until: 90_000 } });
    state = next.state;
    return next.delayMs;
  };
  assert.deepEqual(['a','b','c','d','e'].map(id => plan(id, 0)), [0,21000,42000,63000,84000]);
  assert.throws(() => plan('f', 0), ImageQueueFull);
  assert.equal(plan('other', 0, 'another'), 0);
  assert.ok(plan('c', 21000) > 0);
  assert.equal(plan('b', 21000), 0);
  assert.equal(plan('c', 42000), 0);
  assert.equal(plan('d', 63000), 0);
  assert.equal(plan('e', 84000), 0);
  assert.throws(() => plan('late', 90000), ImageQueueFull);
  state = {};
  assert.equal(plan('a', 100, 'a', true, 0), 30900);
  assert.equal(plan('b', 100, 'b', true, 0), 61900);
  assert.throws(() => plan('c', 100, 'c', true, 0), ImageQueueFull);
  state = {};
  assert.deepEqual(['1','2','3','4','5'].map(id => plan(id, 0, 'a', false)), [0,0,0,0,5000]);
  let attempts = 0;
  await assert.rejects(runWithImageQueue(async () => {
    attempts++;
    return { kind: 'image_wait', delayMs: 90_000 };
  }), ImageQueueFull);
  assert.equal(attempts, 1);
});

test('queue, provider rejection, confirmed refund and uncertain outcomes stay distinct', () => {
  for (const locale of ['en','fr','es']) {
    const expected = imageQueueCopy(locale);
    const translate = (message: string) => getKnownGenerationFailureMessage({ locale, message });
    assert.equal(translate(new ImageQueueFull().message), expected.full);
    assert.equal(translate('Google Vertex image request failed (429).'), expected.busy);
    assert.equal(translate(imageQueueCopy().busy + ' ' + imageQueueCopy().refunded), expected.busy + ' ' + expected.refunded);
    assert.equal(translate(imageQueueCopy().checking), expected.checking);
    assert.ok(localizeGenerationRefundDescription('Refund Nano Banana 3 - 1 image - ' + imageQueueCopy().busy, locale)?.includes(expected.busy));
    assert.equal(translate('The image request outcome is uncertain. Keep this job ID for support; do not resubmit.'), expected.uncertain);
  }
});

test('concurrent clients share one model window, cancellation and overflow cannot charge, replay recovers', async () => {
  const db = await startDisposablePostgres('image-queue');
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = db.databaseUrl;
  try {
    await createPaidGenerationTestSchema(db.pool);
    await db.pool.query(`CREATE TABLE app_customer_tariff_state (singleton BOOLEAN PRIMARY KEY, revision BIGINT, active BOOLEAN);
      INSERT INTO app_customer_tariff_state VALUES (TRUE, 7, TRUE);
      INSERT INTO app_receipts (user_id,type,amount_cents,currency) VALUES ('owner','topup',100,'USD')`);
    const reserve = (jobId: string, signal?: AbortSignal) => createAtomicInitialImageJob({
      userId: 'owner', amountCents: 6, currency: 'USD', description: 'Queue test', jobId,
      surface: 'image', billingProductKey: null, applicationFeeCents: null, vendorAccountId: null,
      engineId, engineLabel: 'Nano Banana 3', mode: 't2i', durationSec: 1, prompt: 'A private test',
      aspectRatio: '1:1', canUpscale: false, finalPriceCents: 6,
      pricingSnapshotJson: JSON.stringify({ totalCents: 6, currency: 'USD', meta: { pricingMode: 'manual_tariff', customerTariffRevision: 7 } }),
      costBreakdownJson: null, settingsSnapshotJson: '{}', visibility: 'private', indexable: false,
      preferredCurrency: 'usd', walletReservation: 'reserve',
    }, { engineId, signal });
    const first = await Promise.all([reserve('first'), reserve('first')]);
    assert.deepEqual(first.map(row => row.kind).sort(), ['created','existing_job']);
    const abort = new AbortController();
    const cancelled = assert.rejects(reserve('cancel', abort.signal), { code: 'image_queue_full' });
    const state = async () => (await db.pool.query('SELECT state FROM image_dispatch_windows')).rows[0].state;
    for (let i=0; i<100 && !(await state()).waiting.length; i++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal((await state()).waiting.length, 1);
    abort.abort();
    await cancelled;
    assert.deepEqual((await state()).waiting, []);
    const results = await Promise.allSettled(Array.from({ length: 6 }, (_, index) =>
      withDbTransaction(tx => requestImageSlot(tx, engineId, 'owner', { id: String(index), deadline: Date.now() + 90000 }))));
    assert.equal(results.filter(r => r.status === 'fulfilled' && r.value?.kind === 'image_wait').length, 4);
    assert.equal(results.filter(r => r.status === 'rejected' && r.reason instanceof ImageQueueFull).length, 2);
    await assert.rejects(reserve('full'), { code: 'image_queue_full' });
    assert.equal((await reserve('first')).kind, 'existing_job');
    assert.doesNotMatch(JSON.stringify(await state()), /A private test|first|cancel/);
    assert.equal((await db.pool.query('SELECT job_id FROM app_jobs')).rowCount, 1);
    assert.deepEqual((await db.pool.query("SELECT job_id FROM app_receipts WHERE type <> 'topup'")).rows, [{ job_id:'first' }]);
  } finally {
    await getDb().end().catch(() => undefined);
    await db.cleanup();
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  }
});
