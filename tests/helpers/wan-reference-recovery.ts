import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { TestContext } from 'node:test';
import { runAlibabaModelStudioPoll } from '../../frontend/server/alibaba-model-studio-poll';
import { withDbTransaction } from '../../frontend/src/lib/db';
import { reconcileWanReferenceHandoffs } from '../../frontend/server/wan-reference-recovery';
import { ensureMediaLibrarySchema } from '../../frontend/src/lib/schema/media-library-schema';
import { AlibabaModelStudioClient } from '../../frontend/src/server/video-providers/alibaba-model-studio/client';
import type { AlibabaVideoPayload } from '../../frontend/src/server/video-providers/alibaba-model-studio/types';
import { createVideoRouterClient } from '../../frontend/src/server/video-providers/videorouter/wan-prime';
import { acceptedVideoRouterQuoteCheck } from './videorouter-estimate';
import type { DisposablePostgres } from './disposable-postgres';

type Fixture = {
  db: DisposablePostgres;
  owner: string;
  prompt: string;
  images: string[];
  price: number;
  request(id: string, router: typeof fetch): {
    reserve(): Promise<{ kind: string }>;
    submit(): Promise<unknown>;
    pricing: unknown;
  };
};

export async function qualifyWanReferenceRecovery(t: TestContext, fixture: Fixture) {
  const { db, owner, images, price, prompt } = fixture;
  const flags = { WAN_PRIME_VIDEOROUTER_CANARY: 'public', VIDEOROUTER_API_KEY: 'offline',
    WAN_PRIME_PURCHASE_CEILING_USD: '', ALIBABA_MODEL_STUDIO_ENABLED: '1' };
  const previous = Object.entries(flags).map(([key]) => [key, process.env[key]] as const);
  Object.assign(process.env, flags);
  t.after(() => {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  const query = async <T = unknown>(sql: string, params: unknown[] = []): Promise<T[]> =>
    (await db.pool.query(sql, params)).rows;
  await query(readFileSync('neon/migrations/47_generation_poll_state.sql', 'utf8'));
  await ensureMediaLibrarySchema();

  for (const scenario of [
    'concurrent-success', 'stale-primary-success', 'duplicate-direct-success', 'duplicate-during-copy',
    'primary-failure-during-copy', 'direct-failure-during-copy', 'alibaba-failed', 'alibaba-wrong-task',
    'alibaba-refused', 'alibaba-unknown', 'alibaba-conflicting-response', 'refund-outage', 'ack-projection-outage', 'attempt-ack-outage', 'output-insert-outage',
    'invalid-grant', 'moderation', 'wrong-task', 'cost-absent', 'late-zero-cost', 'nonzero-cost',
    'primary-output', 'changed-refs', 'historical-attempt', 'over-ceiling', 'original-ceiling',
    'already-projected', 'already-refunded', 'wrong-charge-amount', 'wrong-charge-currency', 'disabled',
  ] as const) {
    await t.test(scenario, async () => {
      const id = 'reference-recovery-' + scenario;
      const waitsForCost = scenario === 'cost-absent' || scenario === 'late-zero-cost';
      const latePrimary = scenario === 'concurrent-success' || scenario === 'stale-primary-success';
      const primaryCopy = scenario === 'primary-failure-during-copy';
      const directReplay = ['duplicate-direct-success', 'duplicate-during-copy', 'direct-failure-during-copy'].includes(scenario);
      const primary = 'botsmart-wanprime:' + scenario;
      const fallback = 'direct-' + scenario;
      const inputUrl = 'https://result.example.test/' + id + '.mp4';
      const ownedUrl = 'https://media.example.test/' + id + '.mp4';
      const grant = (url: string) => url + '?X-Amz-Signature=second-supplier-fixture';
      let firstReferenceGrant = '';
      let estimates = 0, routerPosts = 0, routerReads = 0, directReads = 0;
      const directPosts: AlibabaVideoPayload[] = [];
      const storage: string[] = [];
      const freshReads: string[] = [];
      let announcePause!: () => void;
      let resumeFirst!: () => void;
      const paused = new Promise<void>(resolve => { announcePause = resolve; });
      const resume = new Promise<void>(resolve => { resumeFirst = resolve; });
      const transport: typeof fetch = async (input, init) => {
        const url = new URL(String(input));
        assert.equal(url.origin, 'https://videorouter.sh');
        if (init?.method === 'POST') {
          const body = JSON.parse(String(init.body));
          assert.equal(body.model, 'alibaba/wan-3.0-prime/botsmart');
          if (url.pathname === '/v1/pricing/estimate') {
            estimates++;
            return Response.json({ object: 'pricing.estimate', type: 'video', currency: 'USD', model: body.model,
              estimated_cost_usd: 0.30, max_cost_usd: 0.30,
              assumptions: { duration_secs: 4, resolution: '720p', aspect_ratio: '16:9', reference_images: images.length },
              request_check: acceptedVideoRouterQuoteCheck('botsmart/wan-3.0-prime', 4, '720p') });
          }
          assert.equal(url.pathname, '/v1/videos');
          routerPosts++;
          firstReferenceGrant = body.input_references[0].image_url.url;
          assert.notEqual(firstReferenceGrant, images[0]);
          return Response.json({ id: primary });
        }
        assert.equal(init?.method, 'GET');
        assert.equal(url.pathname, '/v1/videos/' + encodeURIComponent(primary));
        routerReads++;
        if (primaryCopy && routerReads === 1)
          return Response.json({ id: primary, status: 'completed', data: [{ url: inputUrl }], cost_usd: 0.30 });
        if (latePrimary && routerReads === 1) {
          announcePause();
          await resume;
          if (scenario === 'stale-primary-success')
            return Response.json({ id: primary, status: 'completed', data: [{ url: 'https://obsolete.example.test/old.mp4' }] });
        }
        return Response.json({ id: scenario === 'wrong-task' ? 'another-task' : primary, status: 'failed',
          ...(waitsForCost && (routerReads === 1 || scenario === 'cost-absent') ? {} : { cost_usd: scenario === 'nonzero-cost' ? 0.01 : 0 }),
          data: scenario === 'primary-output' ? [{ url: inputUrl }] : [],
          error: scenario === 'moderation' ? { type: 'provider_invalid_input', message: 'Content policy rejected the prompt.' } :
            { type: 'provider_invalid_input', message: 'task failed, code: InvalidParameter , message: Failed to download media (media[1], url: ' + firstReferenceGrant + ')' } });
      };
      const directClient = new AlibabaModelStudioClient({ apiKey: 'offline', baseUrl: 'https://dashscope-intl.aliyuncs.com',
        fetchFn: async (input, init) => {
          const url = new URL(String(input));
          assert.equal(url.origin, 'https://dashscope-intl.aliyuncs.com');
          if (init?.method === 'POST') {
            assert.equal(url.pathname, '/api/v1/services/aigc/video-generation/video-synthesis');
            directPosts.push(JSON.parse(String(init.body)));
            if (scenario === 'alibaba-conflicting-response') return Response.json({
              code: 'InsufficientBalance', output: {task_id: fallback, task_status: 'PENDING'},
            }, {status: 400});
            if (scenario === 'alibaba-unknown') throw Error('lost acknowledgement after POST');
            if (scenario === 'alibaba-refused' || scenario === 'refund-outage') return Response.json({ code: 'InvalidParameter' }, { status: 400 });
            return Response.json({ output: { task_status: 'PENDING', task_id: fallback } });
          }
          directReads++;
          if (scenario === 'duplicate-direct-success' && directReads === 1) { announcePause(); await resume; }
          assert.equal(url.pathname, '/api/v1/tasks/' + fallback);
          return Response.json({ output: scenario === 'alibaba-failed' || (scenario === 'direct-failure-during-copy' && directReads > 1) ?
            { task_id: fallback, task_status: 'FAILED', code: 'InvalidParameter', message: 'Reference media could not be read.' } :
            { task_id: scenario === 'alibaba-wrong-task' ? 'other-customer-task' : fallback, task_status: 'SUCCEEDED', video_url: inputUrl } });
        } });
      const poll = async (provider: 'videorouter' | 'alibaba_model_studio') => {
        const response = await runAlibabaModelStudioPoll({ jobId: id, provider, deps: {
          queryFn: query, settlement: { withTransaction: cb => withDbTransaction(cb, { pool: db.pool }) },
          getVideoRouterClientFn: () => createVideoRouterClient('offline', transport),
          getAlibabaModelStudioClientFn: () => directClient,
          wanReferenceRecovery: {
            enabled: scenario !== 'disabled',
            submit: (payload: AlibabaVideoPayload) => directClient.createVideo(payload),
            read: async ({ url, userId }) => {
              freshReads.push(url);
              assert.equal(userId, owner);
              if (scenario === 'invalid-grant') throw Error('MEDIA_NOT_AVAILABLE');
              return grant(url);
            },
          },
          ensureFastStartVideoFn: async ({ videoUrl, userId, jobId, idempotentOutput }) => {
            storage.push('video');
            if ((primaryCopy || scenario === 'duplicate-during-copy' || scenario === 'direct-failure-during-copy') && storage.length === 1) {
              announcePause();
              await resume;
            }
            assert.equal(idempotentOutput, true);
            assert.deepEqual([videoUrl, userId, jobId], [inputUrl, owner, id]);
            return ownedUrl;
          },
          detectVideoDimensionsFn: async () => ({ width: 1280, height: 720 }),
          ensureJobThumbnailFn: async () => { storage.push('thumbnail'); return null; },
          generateAndPersistJobKeyframesFn: async () => { storage.push('keyframes'); return null; },
          generateAndPersistJobPreviewVideoFn: async () => { storage.push('preview'); return null; },
        } });
        assert.equal(response.status, 200);
        return (await response.json()).updates as number;
      };
      const expirePoll = async () => {
        await query("UPDATE app_jobs SET updated_at=NOW()-INTERVAL '2 minutes' WHERE job_id=$1", [id]);
        await query("UPDATE generation_poll_state SET started_at=NOW()-INTERVAL '3 minutes',lease_until=NOW()-INTERVAL '1 second' WHERE job_id=$1", [id]);
      };
      const overlapAfterLeaseExpiry = async (provider: 'videorouter' | 'alibaba_model_studio') => {
        // Pause a real provider read (or storage copy), then let a fresh worker take the expired SQL lease.
        const slow = poll(provider);
        await Promise.race([paused, slow.then(() => assert.fail('first worker never reached its barrier'))]);
        try {
          await expirePoll();
          await poll(provider);
        } finally { resumeFirst(); }
        await slow;
      };
      const ledger = () => query<{type: string, amount_cents: number}>(
        'SELECT type,amount_cents FROM app_receipts WHERE job_id=$1 ORDER BY id', [id]);
      const outputs = () => query<{url: string, user_id: string, status: string}>(
        'SELECT url,user_id,status FROM job_outputs WHERE job_id=$1', [id]);
      const job = async () => (await db.pool.query('SELECT * FROM app_jobs WHERE job_id=$1', [id])).rows[0];
      const attempts = () => db.pool.query('SELECT a.* FROM provider_attempts a JOIN app_jobs j ON j.id=a.job_id WHERE j.job_id=$1 ORDER BY attempt_index', [id]).then(r => r.rows);
      const run = fixture.request(id, transport);
      assert.equal((await run.reserve()).kind, 'created');
      if (scenario === 'original-ceiling') process.env.WAN_PRIME_PURCHASE_CEILING_USD = '0.40';
      try { await Promise.all([run.submit(), run.submit()]); }
      finally { process.env.WAN_PRIME_PURCHASE_CEILING_USD = ''; }
      const charge = { type: 'charge', amount_cents: price };
      assert.deepEqual(await ledger(), [charge]);
      assert.deepEqual([estimates, routerPosts, (await job()).provider_job_id], [1, 1, primary]);
      if (scenario === 'changed-refs') {
        await query("UPDATE app_jobs SET settings_snapshot=jsonb_set(settings_snapshot,'{refs,referenceImages}',$2) WHERE job_id=$1",
          [id, JSON.stringify(images.slice().reverse())]);
      }
      if (scenario === 'historical-attempt') {
        await query("UPDATE provider_attempts a SET request_snapshot=a.request_snapshot-'wanReferenceRecoveryHash' FROM app_jobs j WHERE a.job_id=j.id AND j.job_id=$1", [id]);
      }
      if (scenario === 'wrong-charge-amount')
        await query("UPDATE app_receipts SET amount_cents=1 WHERE job_id=$1 AND type='charge'", [id]);
      if (scenario === 'wrong-charge-currency')
        await query("UPDATE app_receipts SET currency='EUR' WHERE job_id=$1 AND type='charge'", [id]);
      if (scenario === 'already-refunded') {
        await query("INSERT INTO app_receipts(job_id,user_id,type,amount_cents,currency) VALUES($1,$2,'refund',$3,'USD')", [id, owner, price]);
        await query("UPDATE app_jobs SET payment_status='refunded_wallet' WHERE job_id=$1", [id]);
      }
      if (scenario === 'already-projected') {
        await query("INSERT INTO job_outputs(id,job_id,user_id,kind,url) VALUES($1,$2,$3,'video',$4)", ['existing-' + id, id, owner, ownedUrl]);
      }
      if (scenario === 'over-ceiling') process.env.WAN_PRIME_PURCHASE_CEILING_USD = '0.40';
      if (scenario === 'refund-outage')
        await query("ALTER TABLE app_receipts ADD CONSTRAINT recovery_refund_outage CHECK (type <> 'refund') NOT VALID");
      if (scenario === 'ack-projection-outage')
        await query("ALTER TABLE app_jobs ADD CONSTRAINT recovery_ack_outage CHECK (provider_job_id NOT LIKE 'direct-%') NOT VALID");
      if (scenario === 'attempt-ack-outage')
        await query("ALTER TABLE provider_attempts ADD CONSTRAINT recovery_attempt_ack_outage CHECK (provider <> 'alibaba_model_studio' OR status <> 'accepted') NOT VALID");
      await expirePoll();
      try {
        if (latePrimary || primaryCopy) await overlapAfterLeaseExpiry('videorouter');
        else await poll('videorouter');
      } finally {
        process.env.WAN_PRIME_PURCHASE_CEILING_USD = '';
      }
      if (waitsForCost) {
        const [original] = await attempts();
        const pending = await job();
        assert.ok(original.request_snapshot.wanRecoveryCostSince, 'first missing cost starts a bounded wait');
        assert.deepEqual([pending.provider_job_id, pending.payment_status], [primary, 'paid_wallet']);
        assert.notEqual(pending.status, 'failed');
        assert.deepEqual(await ledger(), [charge]);
        assert.deepEqual([directPosts.length, storage.length], [0, 0]);
        if (scenario === 'cost-absent') {
          // Preserve the first observation across repeat polls; the clock cannot restart.
          await expirePoll();
          await poll('videorouter');
          assert.equal((await attempts())[0].request_snapshot.wanRecoveryCostSince, original.request_snapshot.wanRecoveryCostSince);
          assert.deepEqual(await ledger(), [charge]);
          await query("UPDATE provider_attempts SET request_snapshot=jsonb_set(request_snapshot,'{wanRecoveryCostSince}',to_jsonb(NOW()-INTERVAL '61 seconds')) WHERE id=$1", [original.id]);
        }
        await expirePoll();
        await Promise.all([poll('videorouter'), poll('videorouter')]);
      }
      if (scenario === 'refund-outage' || scenario === 'ack-projection-outage' || scenario === 'attempt-ack-outage') {
        const expected = {
          'refund-outage': {jobTask: null, attemptTask: null, status: 'failed', repair: 'ALTER TABLE app_receipts DROP CONSTRAINT recovery_refund_outage'},
          'ack-projection-outage': {jobTask: null, attemptTask: fallback, status: 'accepted', repair: 'ALTER TABLE app_jobs DROP CONSTRAINT recovery_ack_outage'},
          'attempt-ack-outage': {jobTask: fallback, attemptTask: null, status: 'fallback_started', repair: 'ALTER TABLE provider_attempts DROP CONSTRAINT recovery_attempt_ack_outage'},
        }[scenario];
        try {
          const pending = await job();
          assert.deepEqual([pending.status, pending.payment_status, pending.provider_job_id],
            ['provider_polling_stalled', 'paid_wallet', expected.jobTask]);
          assert.deepEqual(await ledger(), [charge]);
          const [, rescue] = await attempts();
          assert.deepEqual([rescue.status, rescue.provider_job_id], [expected.status, expected.attemptTask]);
          await Promise.all([poll('videorouter'), poll('alibaba_model_studio')]);
          assert.equal(directPosts.length, 1);
          assert.equal(directReads, 0, 'polling cannot use the backup task ID until its attempt is repaired');
        } finally {
          await query(expected.repair);
        }
        const reconcile = () => reconcileWanReferenceHandoffs(query, cb => withDbTransaction(cb, { pool: db.pool }));
        assert.ok((await Promise.all([reconcile(), reconcile()])).every(result => result.errors === 0));
        assert.deepEqual(await reconcile(), { checked: 0, errors: 0 });
        if (scenario === 'attempt-ack-outage') {
          const [, repaired] = await attempts();
          assert.deepEqual([repaired.status, repaired.provider_job_id], ['accepted', fallback]);
          assert.equal(directPosts.length, 1);
        }
      }
      const completes = primaryCopy || latePrimary || directReplay ||
        ['ack-projection-outage', 'attempt-ack-outage', 'output-insert-outage', 'late-zero-cost'].includes(scenario);
      const recovers = (completes && !primaryCopy) || ['alibaba-failed', 'alibaba-wrong-task', 'alibaba-refused', 'alibaba-unknown', 'alibaba-conflicting-response', 'refund-outage'].includes(scenario);
      assert.equal(directPosts.length, recovers ? 1 : 0);
      if (recovers) {
        assert.deepEqual(freshReads, images);
        assert.deepEqual(directPosts[0], { model: 'wan3.0-video-prime', input: { prompt,
          media: images.map(url => ({ type: 'reference_image', url: grant(url) })) },
          parameters: { duration: 4, resolution: '720P', ratio: '16:9', audio: true, prompt_extend: false, watermark: false } });
      }
      if ((completes && !primaryCopy) || scenario === 'alibaba-failed' || scenario === 'alibaba-wrong-task') {
        const recovered = await job();
        assert.deepEqual([recovered.provider, recovered.provider_job_id, recovered.payment_status], ['alibaba_model_studio', fallback, 'paid_wallet']);
        assert.deepEqual(await ledger(), [charge]);
        assert.deepEqual(storage, []);
        assert.deepEqual(await outputs(), []);
        await expirePoll();
        if (scenario === 'output-insert-outage') {
          await query("ALTER TABLE job_outputs ADD CONSTRAINT recovery_output_outage CHECK (kind <> 'video') NOT VALID");
          try {
            assert.equal(await poll('alibaba_model_studio'), 0);
            const beforeRetry = await job();
            assert.notEqual(beforeRetry.status, 'completed', 'an unprojected output must remain retryable');
            assert.equal(beforeRetry.video_url, null);
            assert.notEqual((await attempts())[1].status, 'completed');
            assert.deepEqual(await outputs(), []);
            assert.deepEqual(await ledger(), [charge]);
            assert.ok(!storage.includes('preview') && !storage.includes('keyframes'));
          } finally { await query('ALTER TABLE job_outputs DROP CONSTRAINT recovery_output_outage'); }
          await expirePoll();
          await Promise.all([poll('alibaba_model_studio'), poll('alibaba_model_studio')]);
          assert.equal(directReads, 2);
        } else if (directReplay) {
          await overlapAfterLeaseExpiry('alibaba_model_studio');
          if (scenario === 'duplicate-direct-success') assert.equal(directReads, 2);
        } else {
          await Promise.all([poll('alibaba_model_studio'), poll('alibaba_model_studio'), poll('videorouter')]);
          assert.equal(directReads, 1);
        }
      }
      await expirePoll();
      await Promise.all([poll('videorouter'), poll('alibaba_model_studio')]);
      assert.equal(directPosts.length, recovers ? 1 : 0, 'a later poll never submits again');
      assert.equal(routerPosts, 1);
      const final = await job();
      const history = await attempts();
      assert.equal(final.final_price_cents, price);
      assert.deepEqual(final.pricing_snapshot, run.pricing);
      const persisted = JSON.stringify({ history, final });
      assert.doesNotMatch(persisted, /X-Amz-Signature/);
      assert.ok(!persisted.includes(firstReferenceGrant));
      if (recovers) {
        assert.deepEqual(history.map(a => a.provider), ['videorouter', 'alibaba_model_studio']);
        assert.equal(history[0].fallback_to_attempt_id, history[1].id);
        assert.equal(history[0].status, 'failed');
        assert.equal(history[0].error_code, 'reference_download_failed');
        assert.equal(history[0].provider_cost_usd, '0.000000');
      } else if (scenario === 'invalid-grant') {
        assert.deepEqual(history.map(a => [a.provider, a.status]), [['videorouter', 'failed'], ['alibaba_model_studio', 'failed']]);
      } else {
        assert.deepEqual(history.map(a => a.provider), ['videorouter']);
      }
      if (completes) {
        assert.equal(routerReads, latePrimary || primaryCopy || scenario === 'late-zero-cost' ? 2 : 1);
        assert.deepEqual([final.status, final.payment_status, final.video_url], ['completed', 'paid_wallet', ownedUrl]);
        assert.equal(history[primaryCopy ? 0 : 1].status, 'completed');
        assert.deepEqual(await outputs(), [{ url: ownedUrl, user_id: owner, status: 'ready' }]);
        // The atomic projection retry asks the idempotent storage owner for the same original again.
        assert.equal(storage.filter(x => x === 'video').length, scenario === 'output-insert-outage' ? 2 : 1);
        assert.deepEqual(await ledger(), [charge]);
      } else {
        assert.deepEqual(storage, []);
        assert.equal(final.video_url, null);
        if (scenario === 'already-projected') {
          assert.deepEqual(await outputs(), [{ url: ownedUrl, user_id: owner, status: 'ready' }]);
          assert.deepEqual([final.status, final.payment_status], ['provider_polling_stalled', 'paid_wallet']);
          assert.deepEqual(await ledger(), [charge]);
        } else assert.deepEqual(await outputs(), []);
        assert.deepEqual(await query('SELECT id FROM media_assets WHERE source_job_id=$1', [id]), []);
        if (scenario === 'wrong-task' || scenario === 'alibaba-wrong-task' || scenario === 'primary-output' || scenario === 'alibaba-unknown' || scenario === 'alibaba-conflicting-response') {
          assert.equal(final.payment_status, 'paid_wallet');
          if (scenario === 'alibaba-unknown' || scenario === 'alibaba-conflicting-response') {
            assert.equal(final.status, 'provider_polling_stalled');
            assert.equal(history[1].status, 'polling_stalled');
          }
          assert.deepEqual(await ledger(), [charge]);
        } else if (scenario === 'wrong-charge-amount' || scenario === 'wrong-charge-currency') {
          assert.deepEqual([final.status, final.payment_status], ['provider_polling_stalled', 'paid_wallet']);
          assert.deepEqual(await ledger(), [{ type: 'charge', amount_cents: scenario === 'wrong-charge-amount' ? 1 : price }]);
        } else if (scenario !== 'already-projected') {
          assert.deepEqual([final.status, final.payment_status], ['failed', 'refunded_wallet']);
          assert.deepEqual(await ledger(), [charge, { type: 'refund', amount_cents: price }]);
          if (scenario === 'alibaba-failed' || scenario === 'alibaba-refused') assert.equal(history[1].status, 'failed');
        }
      }
    });
  }
}
