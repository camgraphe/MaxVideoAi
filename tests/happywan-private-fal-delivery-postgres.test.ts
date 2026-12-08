import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { build } from 'esbuild';
import { EDITORIAL_OWNED_MEDIA_PREFIX } from '../frontend/lib/media-read-access';
import { readHappyWanFalQueueTimeout } from '../frontend/server/fal-webhook-status';
import { createPaidGenerationTestSchema, startDisposablePostgres } from './helpers/disposable-postgres';

const remoteVideo = 'https://provider.example.test/result.mp4';
const storageOrigin = 'https://storage.example.test';
const ownerDirectory = createHash('sha256').update('owner').digest('hex').slice(0, 32);
const storedVideo = [storageOrigin, EDITORIAL_OWNED_MEDIA_PREFIX, ownerDirectory, 'result.mp4'].join('/');
type DeliveryFinalizer = typeof import('../frontend/server/fal-webhook-handler').updateJobFromFalWebhook;

test('duplicate successful Fal notifications queue a private HappyWan delivery that the scheduled owner completes', { timeout: 30_000 }, async () => {
  const db = await startDisposablePostgres('wan-delivery');
  try {
    await createPaidGenerationTestSchema(db.pool);
    await db.pool.query(await readFile('neon/migrations/47_generation_poll_state.sql', 'utf8'));
    await db.pool.query(`
      CREATE TABLE fal_queue_log (job_id text, provider text, provider_job_id text, engine_id text, status text, payload jsonb, created_at timestamptz DEFAULT NOW());
      INSERT INTO app_jobs (job_id,user_id,engine_id,engine_label,visibility,status,progress,provider,provider_job_id,
          payment_status,final_price_cents,currency,duration_sec,settings_snapshot)
        VALUES ('job','owner','happywan','HappyWan','private','running',25,'fal','request','paid_wallet',123,'USD',42,'{"core":{"resolution":"720p"}}');
      INSERT INTO app_receipts (user_id,job_id,type,amount_cents,currency,surface) VALUES ('owner','job','charge',123,'USD','video');
    `);

    const result = { video: { url: remoteVideo } };
    const event = { request_id: 'request', status: 'OK', payload: result };
    let providerReads = 0;
    let providerResult: { video?: { url: string } } = result;
    let duringThumbnail: (() => Promise<null>) | undefined;
    const copies: Array<{ jobId: string; userId: string; ownedPrivateOutput: boolean; videoUrl: string }> = [];
    const projections: Array<{ video_url: string | null }> = [];
    let duringCopy: (() => Promise<string | null>) | undefined;
    const noMedia = async () => null;
    const unexpected = () => { throw new Error('Unexpected generation or settlement in private delivery'); };
    const boundaries: Record<string, object> = {
      '@/lib/db': { query: async (sql: string, values: unknown[]) => (await db.pool.query(sql, values)).rows },
      '@/lib/fal-catalog': { resolveFalModelId: async () => 'fixture/model' },
      '@fal-ai/client': { ApiError: Error },
      '@/lib/env': { ENV: {} },
      '@/lib/fal-client': { getFalClient: () => ({ queue: {
        status: async (_model: string, { requestId }: { requestId: string }) => ({ status: 'COMPLETED', request_id: requestId }),
        result: async (_model: string, { requestId }: { requestId: string }) => {
          providerReads++;
          return { data: providerResult, requestId };
        },
      } }) },
      '@/server/fal-job-sync': { fetchFalJobMedia: async () => { providerReads++; return { videoUrl: remoteVideo }; } },
      '@/config/falEngines': { getFalEngineById: () => ({ category: 'video' }) },
      './fal-webhook-engine': { inferEngineFromPayload: unexpected, getUpscaleToolMediaType: () => null },
      'node:crypto': { createHash, randomUUID },
      'next/server': { NextResponse: Response },
      '@/server/tools/finishing-poll': { reconcileFinishingJobs: unexpected },
      '@/server/tools/creator-operations': { refreshCreatorOperations: unexpected },
      '@/server/subtitles/reconciliation': { reconcileSubtitleOperations: unexpected },
      '@/server/admin-job-tools': { linkFalJob: unexpected },
      '@/server/media-library/mcp-output-assets': { backfillCompletedMcpJobOutputs: unexpected },
      '@/server/fal-stale-provisionals': { reconcileStaleFalProvisionals: unexpected },
      '@aws-sdk/client-s3': {},
      '@aws-sdk/s3-request-presigner': {},
      '@/server/video-faststart': {
        ensureFastStartVideo: async (input: typeof copies[number]) => {
          copies.push(input);
          return duringCopy ? await duringCopy() : storedVideo;
        },
      },
      '@/server/thumbnails': {
        ensureJobThumbnail: async () => duringThumbnail ? duringThumbnail() : null,
        isPlaceholderThumbnail: (url: string | null) => !url || url.startsWith('/assets/frames/'),
      },
      '@/server/video-keyframes': { generateAndPersistJobKeyframes: noMedia },
      '@/server/video-preview': { generateAndPersistJobPreviewVideo: noMedia },
      '@/server/media/detect-has-audio': { detectHasAudioStream: noMedia, detectVideoDimensions: noMedia },
      '@/server/media-library': { upsertLegacyJobOutputs: async (input: typeof projections[number]) => { projections.push(input); } },
      '@/server/video-providers/provider-attempts': { syncProviderAttemptTerminalStatus: noMedia },
      './fal-webhook-draft-cache': { captureCompletedFalDraftCache: noMedia },
      './fal-webhook-provisional': { createProvisionalJobFromWebhook: unexpected },
      './fal-webhook-refunds': { withWalletFailureSettlement: unexpected },
      './fal-webhook-image-output': { persistFalWebhookImageOutputs: unexpected },
      './upscale-duration-integrity': { checkUpscaleDuration: unexpected, rejectTruncatedUpscale: unexpected },
    };
    const frontend = path.resolve('frontend');
    const bundle = await build({
      absWorkingDir: frontend, tsconfig: path.join(frontend, 'tsconfig.json'),
      stdin: { contents: "export { updateJobFromFalWebhook } from './server/fal-webhook-handler'; export { runFalPoll } from './server/fal-poll';", resolveDir: frontend },
      bundle: true, platform: 'node', format: 'cjs', write: false,
      plugins: [{ name: 'offline-boundaries', setup(builder) {
        builder.onResolve({ filter: /.*/ }, ({ path: name }) => name in boundaries ? { path: name, external: true } : undefined);
      } }],
    });
    const module = { exports: {} as {
      updateJobFromFalWebhook: DeliveryFinalizer;
      runFalPoll: typeof import('../frontend/server/fal-poll').runFalPoll;
    } };
    runInNewContext(bundle.outputFiles[0].text, {
      module, exports: module.exports, require: (name: string) => {
        if (!(name in boundaries)) throw new Error('Unmocked I/O boundary: ' + name);
        return boundaries[name];
      }, AbortSignal, Buffer, URL, process: { env: { S3_PUBLIC_BASE_URL: storageOrigin } }, console: { info() {}, warn() {}, error() {} },
    });
    const deliver = module.exports.updateJobFromFalWebhook;
    const deliverFromWorker = (jobId: string, notification: typeof event) =>
      deliver(notification, undefined, undefined, { privateDeliveryJob: { jobId, engineId: 'happywan' } });
    const runDeliveryCron = async () => (await module.exports.runFalPoll({}, { privateDeliveryOnly: true })).json();
    const job = async () => (await db.pool.query(
      "SELECT status, progress, provider_job_id, payment_status, video_url, settings_snapshot FROM app_jobs WHERE job_id='job'"
    )).rows[0];
    const receipts = async () => (await db.pool.query("SELECT type, amount_cents, currency FROM app_receipts WHERE job_id='job'")).rows;
    const charged = [{ type: 'charge', amount_cents: 123, currency: 'USD' }];

    await Promise.all([deliver(event), deliver({ ...event, payload: {} })]);
    assert.equal(copies.length, 0, 'webhook and status reads must never copy the provider file');
    assert.equal(providerReads, 0, 'successful notifications must not refetch the provider result');
    assert.ok(projections.every(row => !row.video_url));
    const pending = await job();
    assert.equal(pending.status, 'processing');
    assert.equal(pending.progress, 90);
    assert.equal(pending.provider_job_id, 'request');
    assert.equal(pending.video_url, null);
    assert.equal(pending.payment_status, 'paid_wallet');
    assert.deepEqual(pending.settings_snapshot.core, { resolution: '720p' });
    assert.ok(pending.settings_snapshot.providerVideoCopy, 'delivery must have a durable checkpoint');
    assert.deepEqual(await receipts(), charged);

    await deliver(event);
    assert.deepEqual((await job()).settings_snapshot.providerVideoCopy, pending.settings_snapshot.providerVideoCopy);
    // The dedicated SQL selector only admits due jobs without a live worker lease.
    await db.pool.query("UPDATE app_jobs SET updated_at=NOW()-INTERVAL '1 minute' WHERE job_id='job'");
    await db.pool.query("INSERT INTO generation_poll_state(job_id,token,started_at,lease_until) VALUES ('job','other-worker',NOW(),NOW()+INTERVAL '6 minutes')");
    assert.equal((await runDeliveryCron()).checked, 0);
    await db.pool.query("UPDATE generation_poll_state SET lease_until=NOW()-INTERVAL '1 minute',started_at=NOW()-INTERVAL '2 minutes' WHERE job_id='job'");

    providerResult = {};
    assert.equal((await runDeliveryCron()).checked, 1);
    const missing = await job();
    assert.equal(missing.status, 'processing');
    assert.equal(missing.progress, 90);
    assert.equal(missing.video_url, null);
    assert.equal(missing.payment_status, 'paid_wallet');
    assert.equal(missing.settings_snapshot.providerVideoCopy.lastReason, 'provider_video_missing');
    assert.equal(missing.settings_snapshot.providerVideoCopy.attempts, 1);
    assert.ok(Date.parse(missing.settings_snapshot.providerVideoCopy.nextRetryAt) > Date.now());
    assert.equal(copies.length, 0);
    assert.ok(projections.every(row => !row.video_url));
    assert.deepEqual(await receipts(), charged);

    providerResult = result;
    assert.equal((await runDeliveryCron()).checked, 0, 'a released lease must not bypass the scheduled retry');
    assert.equal(providerReads, 1, 'neither skip nor the finalizer makes an extra provider result read');
    // Advance the three independent retry clocks in this disposable database only.
    await db.pool.query(`
      UPDATE app_jobs SET settings_snapshot=jsonb_set(settings_snapshot,'{providerVideoCopy,nextRetryAt}',to_jsonb((NOW()-INTERVAL '2 minutes')::text)),
        updated_at=NOW()-INTERVAL '2 minutes' WHERE job_id='job';
      UPDATE generation_poll_state SET started_at=NOW()-INTERVAL '2 minutes' WHERE job_id='job';
      UPDATE fal_queue_log SET created_at=NOW()-INTERVAL '2 minutes' WHERE provider_job_id='request';
    `);
    const thumbnailStarted = Promise.withResolvers<void>();
    const thumbnailRelease = Promise.withResolvers<null>();
    duringThumbnail = () => { thumbnailStarted.resolve(); return thumbnailRelease.promise; };
    const recovery = runDeliveryCron();
    try {
      await Promise.race([thumbnailStarted.promise, recovery.then(async () => {
        const finish = await job();
        assert.fail('Expected thumbnail work after provider recovery, got ' + finish.status + ' / '
          + finish.settings_snapshot?.providerVideoCopy?.lastReason);
      })]);
      const downloadable = await job();
      assert.equal(downloadable.status, 'completed', 'the original must be available while the thumbnail is blocked');
      assert.equal(downloadable.video_url, storedVideo);
      assert.ok(projections.some(row => row.video_url === storedVideo));
    } finally {
      thumbnailRelease.resolve(null);
      duringThumbnail = undefined;
      await recovery;
    }
    assert.equal(copies.length, 1);
    const copy = copies[0];
    assert.equal(copy.jobId, 'job');
    assert.equal(copy.userId, 'owner');
    assert.equal(copy.ownedPrivateOutput, true);
    assert.equal(copy.videoUrl, remoteVideo);
    const completed = await job();
    assert.equal(completed.status, 'completed');
    assert.equal(completed.progress, 100);
    assert.equal(completed.provider_job_id, 'request');
    assert.equal(completed.video_url, storedVideo);
    assert.equal(completed.payment_status, 'paid_wallet');
    assert.ok(projections.some(row => row.video_url === storedVideo));
    assert.deepEqual(await receipts(), charged);

    await deliver(event);
    assert.equal((await job()).video_url, storedVideo);
    assert.equal((await job()).status, 'completed');
    assert.equal(copies.length, 1);
    assert.deepEqual(await receipts(), charged);

    // A genuine provider output remains deliverable whether the failure settled
    // before the success notification or while its private file was in transit.
    for (const timing of ['before-copy', 'during-copy']) {
      const jobId = 'timeout-' + timing;
      const requestId = 'request-' + timing;
      const timeout = readHappyWanFalQueueTimeout('happywan', requestId, {
        request_id: requestId, status: 'COMPLETED', error_type: 'request_timeout',
      });
      assert.ok(timeout);
      await db.pool.query(`
        INSERT INTO app_jobs (job_id,user_id,engine_id,visibility,status,progress,provider,provider_job_id,
            payment_status,final_price_cents,currency,duration_sec)
          VALUES ($1,'owner','happywan','private','processing',90,'fal',$2,'paid_wallet',123,'USD',42)`, [jobId, requestId]);
      await db.pool.query(`INSERT INTO app_receipts (user_id,job_id,type,amount_cents,currency,surface)
        VALUES ('owner',$1,'charge',123,'USD','video')`, [jobId]);
      const settleFailure = async () => {
        await db.pool.query(`
          WITH terminal AS (
            UPDATE app_jobs SET status='failed',payment_status='refunded_wallet',message=$2 WHERE job_id=$1
            RETURNING user_id, job_id
          )
          INSERT INTO app_receipts (user_id,job_id,type,amount_cents,currency,surface)
          SELECT user_id,job_id,'refund',123,'USD','video' FROM terminal`, [jobId, timeout.response.error]);
      };
      const recoveredEvent = { ...event, request_id: requestId };
      if (timing === 'before-copy') {
        await settleFailure();
        await deliver(recoveredEvent);
      } else {
        duringCopy = async () => { await settleFailure(); return storedVideo; };
      }
      await deliverFromWorker(jobId, recoveredEvent);
      duringCopy = undefined;
      const recovered = await db.pool.query(
        'SELECT provider_job_id,status,payment_status,video_url FROM app_jobs WHERE job_id=$1', [jobId]
      );
      assert.deepEqual(recovered.rows, [{
        provider_job_id: requestId, status: 'completed', payment_status: 'refunded_wallet', video_url: storedVideo,
      }], timing);
      const amounts = await db.pool.query('SELECT type,amount_cents,currency FROM app_receipts WHERE job_id=$1 ORDER BY type', [jobId]);
      assert.deepEqual(amounts.rows, [...charged, { type: 'refund', amount_cents: 123, currency: 'USD' }], timing);
    }

    for (const changed of ['request', 'video']) {
      const jobId = 'rebound-' + changed;
      const requestId = 'original-' + changed;
      const winningRequest = changed === 'request' ? 'replacement-request' : requestId;
      const winningVideo = changed === 'video' ? storedVideo.replace('result.mp4', 'replacement.mp4') : null;
      await db.pool.query(`
        INSERT INTO app_jobs (job_id,user_id,engine_id,visibility,status,progress,provider,provider_job_id,payment_status)
        VALUES ($1,'owner','happywan','private','processing',90,'fal',$2,'paid_wallet')`, [jobId, requestId]);
      duringCopy = async () => {
        await db.pool.query('UPDATE app_jobs SET provider_job_id=$2,video_url=$3 WHERE job_id=$1', [jobId, winningRequest, winningVideo]);
        return storedVideo;
      };
      await deliverFromWorker(jobId, { ...event, request_id: requestId });
      duringCopy = undefined;
      const saved = await db.pool.query('SELECT provider_job_id,video_url,status FROM app_jobs WHERE job_id=$1', [jobId]);
      assert.deepEqual(saved.rows, [{ provider_job_id: winningRequest, video_url: winningVideo, status: 'processing' }],
        'the slow copy must yield when the persisted ' + changed + ' changes');
    }
  } finally {
    await db.cleanup();
  }
});
