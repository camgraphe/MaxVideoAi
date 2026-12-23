import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createPaidGenerationTestSchema, startDisposablePostgres } from './helpers/disposable-postgres';
import { getDb, withDbTransaction } from '../frontend/src/lib/db';
import { ENV } from '../frontend/src/lib/env';
import { createInitialVideoJobInExecutor, type CreateVideoInitialJobParams } from '../frontend/app/api/generate/_lib/initial-video-job';
import { prepareKlingFinal, quoteKlingDraft } from '../frontend/server/kling-v45/workflow';
import { readDraftSource, resolveDraftProof, type KlingFinalReservation } from '../frontend/server/kling-v45/source';
import { klingPurchaseBinding } from '../frontend/server/kling-v45/account';
import { parseFalQueueReceipt } from '../frontend/src/lib/fal-queue-receipt';
import { buildFalGenerationRequest } from '../frontend/src/lib/fal-request-body';
import { KLING_V45_ENDPOINTS as endpoints } from '../frontend/src/config/fal-engines/kling-v4-5-preview';

const engineId = 'kling-v4-5-preview';
const userId = 'owner';
const prompt = 'Follow a yellow bike alongside a train, then cut inside the carriage.';
const draftJobId = 'source';
const identity = { userId, draftJobId };
const requestId = 'pending_request';
const queue = 'https://queue.fal.run/kling/v4.5-preview/requests/' + requestId;
const request = { engineId, klingDraft: { draftJobId, confirmedTotalCents: 369, confirmedCurrency: 'USD' } };
const settings = { engineId, prompt, inputMode: 't2v', core: { durationSec: 10, resolution: '480p', aspectRatio: '16:9' },
  refs: { inputs: null }, falQueueReceiptRequired: { requestId } };

function finalParams(jobId: string, klingFinal: KlingFinalReservation): CreateVideoInitialJobParams {
  const quote = { totalCents: 369, meta: { pricingMode: 'manual_tariff', customerTariffRevision: 4 } };
  return { jobId, userId, paymentMode: 'wallet', walletReservation: 'reserve',
    funding: { kind: 'wallet', reservation: 'reserve' }, preferredCurrency: 'usd', resolvedCurrencyLower: 'usd',
    klingFinal, pendingReceipt: { userId, jobId, amountCents: 369, currency: 'USD', description: 'Final 1080p',
      snapshot: quote, auditPricingSnapshot: quote, applicationFeeCents: null, vendorAccountId: null },
    jobInsert: { jobId, userId, engineId, engineLabel: 'Kling 4.5 Preview', durationSec: 10,
      prompt, thumbUrl: '/thumb.svg', aspectRatio: '16:9', hasAudio: true, canUpscale: false,
      previewFrame: '/thumb.svg', batchId: null, groupId: null, iterationIndex: null, iterationCount: 1,
      renderIdsJson: null, heroRenderId: null, localKey: null, message: null, etaSeconds: null, etaLabel: null,
      provider: 'fal', finalPriceCents: 369, pricingSnapshotJson: JSON.stringify(quote), costBreakdownJson: null,
      settingsSnapshotJson: JSON.stringify({ klingDraftOrigin: { draftJobId }, inputMode: 't2v',
        core: { durationSec: 10, resolution: '1080p' } }), currency: 'USD',
      vendorAccountId: null, paymentStatus: 'paid_wallet', stripePaymentIntentId: null, stripeChargeId: null,
      visibility: 'private', indexable: false } };
}

test('fal receipt, account, owned 480p output, expiry and wallet charge are tied to the same take', { timeout: 90000 }, async () => {
  const db = await startDisposablePostgres('kling45-final');
  const previous = { DATABASE_URL: process.env.DATABASE_URL, NODE_ENV: process.env.NODE_ENV, PRICING_SANDBOX: process.env.PRICING_SANDBOX };
  const key = ENV.FAL_API_KEY;
  Object.assign(process.env, { DATABASE_URL: db.databaseUrl, PRICING_SANDBOX: '1', NODE_ENV: 'development' });
  Object.assign(ENV, { FAL_API_KEY: 'offline:fixture-only' });
  try {
    await createPaidGenerationTestSchema(db.pool);
    await db.pool.query(`
      CREATE TABLE job_outputs (id text PRIMARY KEY, job_id text, user_id text, position integer, kind text, status text, storage_url text, url text);
      CREATE TABLE fal_queue_log (id bigserial PRIMARY KEY, job_id text, engine_id text, provider text, provider_job_id text, status text, payload jsonb);
      CREATE TABLE engine_settings(engine_id text, options jsonb, pricing jsonb, updated_at timestamptz, updated_by text);
      CREATE TABLE engine_overrides(engine_id text, active boolean, availability text, status text, latency_tier text);
      INSERT INTO job_outputs VALUES('output','source','owner',0,'video','ready','owned.mp4',NULL);`);
    for (const migration of ['27_pricing_admin_cockpit.sql', '54_customer_tariff_cells.sql', '55_customer_tariff_versions.sql']) {
      await db.pool.query(readFileSync('neon/migrations/' + migration, 'utf8'));
    }
    await db.pool.query('UPDATE app_customer_tariff_state SET revision=4,active=TRUE');
    await db.pool.query(`INSERT INTO app_jobs (job_id,user_id,engine_id,provider,provider_job_id,surface,status,settings_snapshot,video_url)
      VALUES ($1,$2,$3,'fal',$4,'video','completed',$5,'owned.mp4')`, [draftJobId, userId, engineId, requestId, settings]);
    const receipt = parseFalQueueReceipt(endpoints.t2v, requestId, { request_id: requestId,
      response_url: queue, status_url: queue + '/status', cancel_url: queue + '/cancel' });
    await db.pool.query(`INSERT INTO fal_queue_log (job_id,provider,engine_id,provider_job_id,status,payload)
      VALUES ('source','fal',$1,$2,'enqueue',$3)`, [engineId, requestId, {
        falQueueReceipt: receipt, klingPurchaseBinding: klingPurchaseBinding(),
      }]);
    const failed = { code: 'DRAFT_UNAVAILABLE' };
    await assert.rejects(prepareKlingFinal('other', request), failed);
    await assert.rejects(quoteKlingDraft({ ...identity, userId: 'other' }), failed);
    const expiresAt = Date.now() + 3600000;
    const draftId = 'p'.repeat(253);
    const result = { video: { url: 'https://fal.media/draft.mp4' }, draft_id: draftId, draft_expires_at: expiresAt };
    const source = await readDraftSource(identity);
    const readQueue = async () => ({ result: async () => ({ requestId, data: result }) });
    await resolveDraftProof(source, false, readQueue as never);
    assert.equal((await db.pool.query('SELECT payload FROM fal_queue_log')).rows[0].payload.klingV45Draft, undefined);
    await resolveDraftProof(source, true, readQueue as never);
    const updated = (await db.pool.query('SELECT settings_snapshot FROM app_jobs')).rows[0].settings_snapshot;
    assert.equal(updated.klingDraftExpiresAt, new Date(expiresAt).toISOString());
    assert.equal(JSON.stringify(updated).includes(draftId), false);
    const quote = await quoteKlingDraft(identity);
    assert.equal(quote.status, 'ready');
    assert.equal(quote.totalCents, 369);
    assert.equal(quote.pricing.meta?.customerTariffRevision, 4);
    assert.equal(JSON.stringify(quote).includes(draftId), false);
    assert.equal(JSON.stringify(quote).includes(requestId), false);
    const { reservation, body } = await prepareKlingFinal(userId, request);
    assert.equal(JSON.stringify(body).includes(draftId), false);
    assert.deepEqual(buildFalGenerationRequest({ ...body, trustedKlingV45Final: reservation }, 'ignored').requestBody, { draft_id: draftId });
    const create = (id: string, overrides = {}) => withDbTransaction(executor =>
      createInitialVideoJobInExecutor(executor, finalParams(id, { ...reservation, ...overrides })));
    Object.assign(ENV, { FAL_API_KEY: 'different:fixture-only' });
    await assert.rejects(quoteKlingDraft(identity), { code: 'DRAFT_TEMPORARILY_UNAVAILABLE' });
    await assert.rejects(create('rotated'), /Draft/i);
    Object.assign(ENV, { FAL_API_KEY: 'offline:fixture-only' });
    await assert.rejects(create('empty-wallet'), /Insufficient/i);
    assert.equal((await quoteKlingDraft(identity)).status, 'ready', 'rollback leaves the take eligible');
    await db.pool.query("INSERT INTO app_receipts(user_id,type,amount_cents,currency,surface) VALUES('owner','topup',5000,'USD','wallet')");
    await assert.rejects(create('cheaper', { confirmedTotalCents: 99 }), /Draft/i);
    await assert.rejects(create('different-proof', { draftId: 'foreign' }), /Draft/i);
    await db.pool.query("UPDATE job_outputs SET storage_url='another.mp4'");
    await assert.rejects(create('replaced-output'), /Draft/i);
    await db.pool.query("UPDATE job_outputs SET storage_url='owned.mp4'");
    await db.pool.query("UPDATE fal_queue_log SET payload=jsonb_set(payload,'{klingV45Draft,draft_expires_at}','1700000000000')");
    await assert.rejects(quoteKlingDraft(identity), { code: 'DRAFT_EXPIRED' });
    await assert.rejects(create('expired'), /Draft/i);
    await db.pool.query("UPDATE fal_queue_log SET payload=jsonb_set(payload,'{klingV45Draft,draft_expires_at}',to_jsonb($1::bigint))", [expiresAt]);
    const charges = async () => (await db.pool.query("SELECT job_id,amount_cents FROM app_receipts WHERE type='charge'")).rows;
    assert.deepEqual(await charges(), []);
    const attempts = await Promise.allSettled([create('final-a'), create('final-b')]);
    assert.equal(attempts.filter(a => a.status === 'fulfilled').length, 1, JSON.stringify(attempts));
    const paid = await charges();
    assert.equal(paid.length, 1);
    assert.equal(paid[0].amount_cents, 369);
    assert.equal((await create(paid[0].job_id)).kind, 'existing_job');
    assert.deepEqual(await quoteKlingDraft(identity), { ok: true, status: 'submitted', jobId: paid[0].job_id });
    await assert.rejects(prepareKlingFinal(userId, request), failed);
    assert.deepEqual(await charges(), paid);
  } finally {
    Object.assign(ENV, { FAL_API_KEY: key });
    await getDb().end().catch(() => undefined);
    await db.cleanup();
    for (const [k,v] of Object.entries(previous)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});
