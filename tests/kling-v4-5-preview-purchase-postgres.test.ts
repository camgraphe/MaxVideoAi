import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { NextRequest } from 'next/server';
import { createPaidGenerationTestSchema, startDisposablePostgres } from './helpers/disposable-postgres';
import { getDb } from '../frontend/src/lib/db';
import { ENV } from '../frontend/src/lib/env';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import { CUSTOMER_TARIFF_REVISION_HEADER } from '../frontend/lib/customer-tariff-revision';
import { buildGenerateRequestOptions } from '../frontend/app/api/generate/_lib/request-options';
import { createProviderJobTracker } from '../frontend/app/api/generate/_lib/provider-job-tracker';
import { executeVideoGeneration, type VideoGenerationAdapters } from '../frontend/src/server/video-generation/execute-video-generation';
import { prepareKlingFinal, quoteKlingDraft } from '../frontend/server/kling-v45/workflow';
import { readDraftSource, resolveDraftProof, type KlingFinalReservation } from '../frontend/server/kling-v45/source';
import { parseFalQueueReceipt } from '../frontend/src/lib/fal-queue-receipt';
import { buildFalGenerationRequest } from '../frontend/src/lib/fal-request-body';
import { KLING_V45_ENDPOINTS, KLING_V45_ID } from '../frontend/src/config/fal-engines/kling-v4-5-preview';
import { KLING_V45_FINAL_ENDPOINT } from '../frontend/src/lib/kling-v4-5-preview';

const engine = getFalEngineById(KLING_V45_ID)!.engine;
const userId = 'viewer';
const prompt = 'Follow a pair of fencers. Cut to their feet and follow their first tango step.';
const slots = ['image_url', 'end_image_url'];
const frames = slots.map((slotId, i) => ({
  slotId, url: 'https://media.maxvideoai.com/user-assets/viewer/frame-' + i + '.png', assetId: 'ma_frame_' + i,
  kind: 'image', type: 'image/png', name: 'frame-' + i + '.png', size: 125000, width: 1280, height: 720,
}));

test('the same web submission path quotes, reserves and queues the owned take and its native finish', { timeout: 120000 }, async () => {
  const db = await startDisposablePostgres('k45-purchase');
  const before = { DATABASE_URL: process.env.DATABASE_URL, NODE_ENV: process.env.NODE_ENV, PRICING_SANDBOX: process.env.PRICING_SANDBOX };
  const key = ENV.FAL_API_KEY;
  Object.assign(process.env, { DATABASE_URL: db.databaseUrl, NODE_ENV: 'development', PRICING_SANDBOX: '1' });
  Object.assign(ENV, { FAL_API_KEY: 'offline:fixture-only' });
  try {
    await createPaidGenerationTestSchema(db.pool);
    for (const name of ['08_admin_controls', '09_engine_settings', '12_app_settings', '27_pricing_admin_cockpit',
      '54_customer_tariff_cells', '55_customer_tariff_versions']) {
      await db.pool.query(readFileSync('neon/migrations/' + name + '.sql', 'utf8'));
    }
    await db.pool.query(`
      UPDATE app_customer_tariff_state SET revision=4,active=TRUE;
      CREATE TABLE profiles(id text primary key, preferred_currency text);
      INSERT INTO profiles VALUES('viewer','usd');
      INSERT INTO app_receipts(user_id,type,amount_cents,currency,surface) VALUES('viewer','topup',5000,'USD','wallet');
      CREATE TABLE job_outputs (id text PRIMARY KEY, job_id text, user_id text, position integer, kind text, status text, storage_url text, url text);
      CREATE TABLE fal_queue_log (id bigserial PRIMARY KEY, job_id text, engine_id text, provider text, provider_job_id text, status text, payload jsonb);
      CREATE TABLE user_assets(asset_id text, user_id text, url text, metadata jsonb, mime_type text, size_bytes bigint, width int, height int);
      CREATE TABLE media_assets(id text,public_id text,user_id text,url text,status text,deleted_at timestamptz,metadata jsonb,
        mime_type text, size_bytes bigint,width int,height int);`);
    for (const f of frames) {
      await db.pool.query("INSERT INTO user_assets VALUES($1,$2,$3,'{}',$4,$5,$6,$7)", [f.assetId,userId,f.url,f.type,f.size,f.width,f.height]);
    }
    const submissions: ReturnType<typeof buildFalGenerationRequest>[] = [];
    // The local provider double records the exact wire payload after the wallet transaction, without network I/O.
    const adapters: VideoGenerationAdapters = {
      async submitGenerateProviderTask({ jobId, falPayload, falInputSummary }) {
        const request = buildFalGenerationRequest(falPayload, 'unused');
        submissions.push(request);
        const requestId = 'fake_' + jobId;
        const url = 'https://queue.fal.run/kling/v4.5-preview/requests/' + requestId;
        const receipt = parseFalQueueReceipt(request.model, requestId, { request_id: requestId,
          response_url: url, status_url: url + '/status', cancel_url: url + '/cancel' });
        const tracker = createProviderJobTracker({ jobId, engineId: engine.id, providerKey: 'fal', prompt, inputSummary: falInputSummary });
        await tracker.persistProviderJobId(requestId, undefined, receipt);
        return { kind: 'accepted_response', body: { ok: true, jobId, status: 'pending' } };
      },
      async submitBytePlusGenerateTask() { throw new Error('unexpected BytePlus fallback'); },
      buildInitialProviderMediaState() { throw new Error('unexpected direct completion'); },
      async resolveProviderMediaState() { throw new Error('unexpected direct result'); },
      async buildMissingProviderJobIdResponse() { throw new Error('missing provider ID'); },
    };
    async function submit(jobId: string, mode: 't2v' | 'i2v', body: Record<string, unknown>, klingFinal?: KlingFinalReservation) {
      const options = buildGenerateRequestOptions({ body, engine, mode, isBytePlusV1a: false });
      if (!options.ok) assert.fail(JSON.stringify(options.body));
      return executeVideoGeneration({
        req: new NextRequest('http://localhost/api/generate', { headers: { [CUSTOMER_TARIFF_REVISION_HEADER]: '4' } }),
        body, requestOptions: options.options, userId, localKey: null, requestStartedAt: Date.now(),
        logMetric: () => undefined, metricState: {}, walletReservation: 'reserve', adapters, klingFinal,
        routeContext: { jobId, mode, engine, payment: { mode: 'wallet' }, isBytePlusV1a: false, providerKey: 'fal',
          providerRoutingPlan: { kind: 'fal_only', primaryProvider: 'fal', fallbackEnabled: false } },
      } as Parameters<typeof executeVideoGeneration>[0]);
    }
    for (const count of [0, 1, 2]) {
      const mode = count ? 'i2v' : 't2v';
      const draftJobId = 'take-' + count;
      const inputs = frames.slice(0, count);
      const framing = ['16:9','9:16','4:3'][count];
      // The stored opening image sets the framing, even when the browser reports stale 16:9 dimensions.
      if (count) await db.pool.query("UPDATE user_assets SET width=$1,height=$2 WHERE asset_id=$3",
        [count === 1 ? 941 : 1448, count === 1 ? 1672 : 1086, frames[0].assetId]);
      const initial = await submit(draftJobId, mode, {
        engineId: engine.id, mode, resolution: '480p', durationSec: 10, durationOption: 10,
        payment: { mode: 'wallet' }, prompt, audio: true, iterationCount: 1, ...(count ? { inputs } : { aspectRatio: '16:9' }),
      });
      assert.equal(initial.body.ok, true, JSON.stringify(initial));
      const first = submissions.at(-1)!;
      assert.equal(first.model, KLING_V45_ENDPOINTS[mode]);
      assert.equal(first.requestBody.resolution, '480p');
      assert.equal(first.requestBody.start_image_url, inputs[0]?.url);
      assert.equal(first.requestBody.end_image_url, inputs[1]?.url);
      assert.equal(first.requestBody.aspect_ratio, count ? undefined : '16:9');
      const videoUrl = 'https://media.maxvideoai.com/private/' + draftJobId + '.mp4';
      await db.pool.query("UPDATE app_jobs SET status='completed',video_url=$1 WHERE job_id=$2", [videoUrl,draftJobId]);
      await db.pool.query("INSERT INTO job_outputs VALUES($1,$1,$2,0,'video','ready',$3,NULL)", [draftJobId,userId,videoUrl]);
      const identity = { userId, draftJobId };
      const source = await readDraftSource(identity);
      const draftId = 'private-token-' + count;
      const proof = { video: { url: videoUrl }, draft_id: draftId, draft_expires_at: Date.now() + 3600000 };
      await resolveDraftProof(source, true, (async () => ({ result: async () => ({
        requestId: 'fake_' + draftJobId, data: proof,
      }) })) as never);
      const quote = await quoteKlingDraft(identity);
      assert.equal(quote.status, 'ready');
      assert.equal(quote.totalCents, 369);
      const final = await prepareKlingFinal(userId, { engineId: engine.id,
        klingDraft: { draftJobId, confirmedTotalCents: quote.totalCents, confirmedCurrency: quote.currency.toUpperCase() } });
      const stale = await submit('stale-' + count, mode, final.body, { ...final.reservation, confirmedTotalCents: 99 });
      assert.equal(stale.status, 409);
      assert.equal(stale.body.error, 'PRICING_REFRESH_REQUIRED');
      const finalJobId = 'finish-' + count;
      const accepted = await submit(finalJobId, mode, final.body, final.reservation);
      assert.equal(accepted.body.ok, true, JSON.stringify(accepted));
      assert.equal(submissions.at(-1)?.model, KLING_V45_FINAL_ENDPOINT);
      assert.deepEqual(submissions.at(-1)?.requestBody, { draft_id: draftId });
      const jobs = (await db.pool.query('SELECT job_id,settings_snapshot,final_price_cents,visibility,has_audio,aspect_ratio FROM app_jobs WHERE job_id IN ($1,$2) ORDER BY final_price_cents', [draftJobId,finalJobId])).rows;
      assert.deepEqual(jobs.map(j => j.final_price_cents), [99,369]);
      assert.deepEqual(jobs.map(j => j.aspect_ratio), [framing,framing], 'both library entries retain the verified framing');
      if (count) assert.ok(jobs.every(j => j.settings_snapshot.core.aspectRatio == null), 'framing is inherited, never an i2v parameter');
      assert.ok(jobs.every(j => j.visibility === 'private' && j.has_audio));
      assert.equal(jobs[1].settings_snapshot.klingDraftOrigin.draftJobId, draftJobId);
      assert.equal(jobs[1].settings_snapshot.core.resolution, '1080p');
      assert.equal(JSON.stringify(jobs).includes(draftId), false);
      assert.deepEqual(await quoteKlingDraft(identity), { ok: true, status: 'submitted', jobId: finalJobId });
    }
    assert.equal(submissions.length, 6);
    assert.deepEqual((await db.pool.query("SELECT amount_cents FROM app_receipts WHERE type='charge' ORDER BY id")).rows.map(r => r.amount_cents),
      [99,369,99,369,99,369]);
  } finally {
    Object.assign(ENV, { FAL_API_KEY: key });
    await getDb().end().catch(() => undefined);
    await db.cleanup();
    for (const [k,v] of Object.entries(before)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});
