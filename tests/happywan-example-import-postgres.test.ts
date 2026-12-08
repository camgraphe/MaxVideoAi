import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import sharp from '../frontend/node_modules/sharp';
import { getDb, withDbTransaction, type QueryExecutor } from '../frontend/src/lib/db';
import { importHappyWanExample, prepareReviewedHappyWanExample, verifyHappyWanExample } from '../frontend/server/marketing-media/happywan-example';
import type { copyMarketingMediaFile } from '../frontend/server/marketing-media/storage';
import { updateMarketingVisibility } from '../frontend/server/marketing-media/manage';
import { appendPlaylistItem, createPlaylist } from '../frontend/server/playlists/mutations';
import { listCatalogMembershipIds } from '../frontend/server/videos-catalog-page';
import { startDisposablePostgres } from './helpers/disposable-postgres';

test('The verified HappyWan Fal original enters the Examples playlist as an independent marketing publication', async (t) => {
  const database = await startDisposablePostgres('happywan-example');
  const previous = process.env.MARKETING_MEDIA_ENABLED;
  const previousDb = process.env.DATABASE_URL;
  process.env.MARKETING_MEDIA_ENABLED = '1';
  process.env.DATABASE_URL = database.databaseUrl;
  t.after(async () => {
    await getDb().end();
    if (previousDb === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDb;
    if (previous === undefined) delete process.env.MARKETING_MEDIA_ENABLED;
    else process.env.MARKETING_MEDIA_ENABLED = previous;
    await database.cleanup();
  });
  const query: QueryExecutor['query'] = async (sql, params) => (await database.pool.query(sql, params as unknown[])).rows;
  const transaction = <T>(run: (db: QueryExecutor) => Promise<T>) => withDbTransaction(run, { pool: database.pool });
  await query(`
    CREATE TABLE user_roles(user_id text, role text);
    CREATE TABLE app_admins(user_id text);
    INSERT INTO user_roles VALUES ('editor','admin');
    CREATE TABLE app_jobs(job_id text, user_id text, engine_id text, engine_label text, duration_sec integer,
      created_at timestamptz, visibility text, indexable boolean, status text, surface text, video_url text, prompt text);
    CREATE TABLE job_outputs(job_id text, kind text, status text, url text, storage_url text);
    CREATE TABLE media_assets(user_id text, url text, status text, deleted_at timestamptz);
    CREATE TABLE app_receipts(id text);
    CREATE TABLE video_seo_pages(video_id text, seo_status text);
    CREATE TABLE playlists(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text UNIQUE, name text, description text, is_public boolean,
      created_by text, updated_by text, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
    CREATE TABLE playlist_items(playlist_id uuid, video_id text, order_index integer, pinned boolean DEFAULT false,
      PRIMARY KEY(playlist_id,video_id));
  `);
  for (const migration of ['52_playlist_curations', '53_playlist_opening', '78_marketing_media'])
    await query(readFileSync('neon/migrations/' + migration + '.sql', 'utf8'));

  const video = Buffer.from('Exact Fal original for the transport fixture');
  const poster = await sharp({ create: { width: 21, height: 9, channels: 3, background: '#13213B' } }).jpeg().toBuffer();
  const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
  const file = (bytes: Buffer, format: string) => ({
    url: 'https://media.maxvideoai.com/editorial/public/model-examples/happywan/' + sha256(bytes) + '.' + format,
    size: bytes.length, sha256: sha256(bytes),
  });
  const original = file(video, 'mp4');
  const sourcePoster = file(poster, 'jpg');
  const engine = { model: 'happywan', endpoint: 'alibaba/happy-wan/text-to-video', title: 'The last vertical train' };
  const settings = { prompt: 'Follow the night train.', duration: 18, resolution: '720p', aspect_ratio: '21:9', audio: true };
  const requestId = '104f47e2-070f-4448-8674-9c409ea121b4';
  const queueUrl = 'https://queue.fal.run/alibaba/happy-wan/requests/' + requestId;
  const providerVideo = 'https://v3.fal.media/files/source.mp4';
  const recordedResult = { video: { url: providerVideo, content_type: 'video/mp4',
    width: 1470, height: 630, file_size: video.length, duration: 18.041667 }, duration: 18.041667 };
  const evidence = {
    schemaVersion: 'maxvideoai-happywan-example/v1',
    proof: { ...engine, prompt: settings.prompt, settings, original, sourcePoster,
      width: 1470, height: 630, durationSeconds: 18.041667, audio: true },
    intent: { ...engine, payload: settings },
    submission: { status: 'IN_QUEUE', request_id: requestId, response_url: queueUrl, status_url: queueUrl + '/status' },
    recordedResult, completedAt: '2026-12-07T18:25:03.728Z',
  };
  assert.throws(() => prepareReviewedHappyWanExample(evidence), /verified HappyWan/);
  const readUrls: string[] = [];
  const dependencies: Parameters<typeof verifyHappyWanExample>[1] = {
    apiKey: 'fixture-key',
    fetcher: async (url, init) => {
      assert.equal(init?.method, 'GET');
      assert.equal(init?.redirect, 'error');
      assert.equal(new Headers(init?.headers).get('authorization'), 'Key fixture-key');
      if (url === queueUrl + '/status') return Response.json({ status: 'COMPLETED', request_id: requestId, response_url: queueUrl });
      assert.equal(url, queueUrl);
      return Response.json(recordedResult);
    },
    open: async (url) => {
      assert.ok([providerVideo, original.url, sourcePoster.url].includes(url));
      readUrls.push(url);
      const isPoster = url === sourcePoster.url;
      const bytes = isPoster ? poster : video;
      return { statusCode: 200, headers: { 'content-type': isPoster ? 'image/jpeg' : 'video/mp4',
        'content-length': String(bytes.length) }, body: (async function* () { yield bytes; })() };
    },
    probe: async (_bytes, file) => ({
      width: 1470, height: 630, hasAudio: true,
      mediaFacts: { source: 'probe', probe: 'ffprobe', version: 1, original: file,
        durationSec: 18.041667, videoDurationSec: 18.041667, containerDurationSec: 18.041667, audioDurationSec: 18 },
    }),
  };
  await assert.rejects(verifyHappyWanExample({ ...evidence, submission: { ...evidence.submission, response_url: 'https://other.invalid' } }, dependencies), /receipt/i);
  await assert.rejects(verifyHappyWanExample({ ...evidence, recordedResult: { ...recordedResult, duration: 18.02 } }, dependencies), /result/i);
  assert.deepEqual(readUrls, []);
  const verified = await verifyHappyWanExample(evidence, dependencies);
  assert.deepEqual(new Set(readUrls), new Set([providerVideo, original.url, sourcePoster.url]));

  const copiedUrls: string[] = [];
  const copyFile: typeof copyMarketingMediaFile = async (item, context) => {
    copiedUrls.push(item.sourceUrl);
    const expected = context.expected!;
    const key = 'marketing-media/' + context.copyId + '/' + expected.sha256 + (item.kind === 'video' ? '.mp4' : '.jpg');
    return { ...expected, sourceUrl: item.sourceUrl, key, url: 'https://media.maxvideoai.com/' + key };
  };
  const mutations = { transaction, copyFile };
  const approval = { actorId: 'editor', permissionConfirmed: true, approvedPlanSha256: verified.fingerprint };
  await assert.rejects(importHappyWanExample(verified, { ...approval, actorId: 'non-admin' }, mutations), /administrator/i);
  await assert.rejects(importHappyWanExample(verified, { ...approval, approvedPlanSha256: 'changed' }, mutations), /plan/i);
  const ready = await importHappyWanExample(verified, approval, mutations);
  assert.equal(ready.state, 'ready');
  assert.equal(ready.visibility, 'private');
  assert.equal(ready.sourceKind, 'fal');
  assert.match(ready.videoId, /^mfal_[a-f0-9]{64}$/);
  assert.deepEqual(ready.recreationSnapshot?.core, {
    durationSec: 18, durationOption: '18', resolution: '720p', aspectRatio: '21:9', audio: true, iterationCount: 1,
  });
  assert.deepEqual(copiedUrls, [original.url, sourcePoster.url]);
  assert.equal((await importHappyWanExample(verified, approval, mutations)).videoUrl, ready.videoUrl);
  assert.deepEqual(copiedUrls, [original.url, sourcePoster.url], 'ready imports are idempotent');

  const collection = await createPlaylist({ name: 'HappyWan Examples', slug: 'family-happywan', isPublic: true, userId: 'editor' });
  assert.equal(collection.isPublic, true);
  assert.deepEqual(collection.usageTargets, ['family-page:happywan']);
  assert.equal(await appendPlaylistItem(collection.id, ready.videoId), 'family-happywan');
  assert.deepEqual(await query('SELECT playlist_id FROM playlist_curations'), []);
  const family = () => listCatalogMembershipIds({ familyId: 'happywan', offset: 0, limit: 24 }, { query });
  assert.deepEqual(await family(), { ids: [], total: 0 });
  await updateMarketingVisibility(ready.videoId, { visibility: 'public', indexable: true }, {
    db: { query }, transaction, enabled: true, purge: async () => assert.fail('Unexpected purge'),
  });
  assert.deepEqual(await family(), { ids: [ready.videoId], total: 1 });

  const publishedTrainId = 'mfal_5fb5e2916b18bd3ffede33025ed64b2c5155a31a5fff0bf14a73b18fd5c52166';
  const reviewedFingerprint = '044c909faf6b0cecf6c1e876c53aa894fde678933c6a50ab106c588c1440d249';
  const wrongCollection = await createPlaylist({ name: 'Model detail', slug: 'examples-happywan', isPublic: true, userId: 'editor' });
  await assert.rejects(appendPlaylistItem(collection.id, ready.videoId, 'reviewed-happywan'), /reviewed HappyWan/);
  const placeTrain = (collectionId = collection.id) => appendPlaylistItem(collectionId, publishedTrainId, 'reviewed-happywan');
  await assert.rejects(placeTrain(wrongCollection.id), /HappyWan Examples collection/);
  await assert.rejects(placeTrain(), /Publish the reviewed HappyWan/);
  await query(`INSERT INTO marketing_media(video_id,copy_id,state,source_fingerprint,source_snapshot,source_record,publication,
      recreation_snapshot,files,size_bytes,attempt_id,copied_by,permission_confirmed)
    SELECT $1,gen_random_uuid(),'ready',$2,source_snapshot,source_record,
      publication||jsonb_build_object('job_id',$1::text,'indexable',false),
      recreation_snapshot,files,size_bytes,gen_random_uuid(),copied_by,true
    FROM marketing_media WHERE video_id=$3`, [publishedTrainId, 'unreviewed', ready.videoId]);
  await assert.rejects(placeTrain(), /Publish the reviewed HappyWan/);
  await query("UPDATE marketing_media SET publication=publication||jsonb_build_object('indexable',true) WHERE video_id=$1", [publishedTrainId]);
  await assert.rejects(placeTrain(), /Publish the reviewed HappyWan/);
  await query('UPDATE marketing_media SET source_fingerprint=$2 WHERE video_id=$1', [publishedTrainId, reviewedFingerprint]);
  assert.deepEqual(await placeTrain(), { slug: 'family-happywan', added: true });
  const selectedOrder = () => query('SELECT order_index,pinned FROM playlist_items WHERE video_id=$1', [publishedTrainId]);
  await query('UPDATE playlist_items SET order_index=99,pinned=true WHERE video_id=$1', [publishedTrainId]);
  assert.deepEqual(await placeTrain(), { slug: 'family-happywan', added: false });
  assert.deepEqual(await selectedOrder(), [{ order_index: 99, pinned: true }]);
  assert.deepEqual(await family(), { ids: [publishedTrainId, ready.videoId], total: 2 });
  assert.deepEqual(await query('SELECT playlist_id FROM playlist_curations'), []);
  await query("INSERT INTO playlist_curations(playlist_id,mode) VALUES ($1,'manual')", [collection.id]);
  await assert.rejects(placeTrain(), /Site placements/);
  assert.deepEqual(await query('SELECT job_id FROM app_jobs'), []);
  assert.deepEqual(await query('SELECT id FROM app_receipts'), []);
  assert.deepEqual(await query('SELECT video_id FROM video_seo_pages'), []);
});
