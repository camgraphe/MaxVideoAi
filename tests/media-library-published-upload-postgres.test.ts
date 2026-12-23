import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getAssetJobHref } from '../frontend/app/(core)/(workspace)/app/library/_lib/library-page-helpers';
import type { BrowseRow } from '../frontend/server/media-library/browse-projection';
import { startDisposablePostgres } from './helpers/disposable-postgres';

test('a verified external upload can reopen only its published recipe, independent of job and receipt ownership', { timeout: 120000 }, async t => {
  const pg = await startDisposablePostgres('published-upload');
  const before = { DATABASE_URL: process.env.DATABASE_URL, MARKETING_MEDIA_ENABLED: process.env.MARKETING_MEDIA_ENABLED };
  process.env.DATABASE_URL = pg.databaseUrl;
  process.env.MARKETING_MEDIA_ENABLED = '1';
  const db = await import('../frontend/src/lib/db');
  t.after(async () => {
    await db.getDb().end();
    for (const [k,v] of Object.entries(before)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
    await pg.cleanup();
  });
  const schema = await import('../frontend/src/lib/schema');
  await schema.ensureAssetSchema();
  await schema.ensureMediaLibrarySchema();
  await schema.ensureMediaLibraryOrganizationSchema();
  const { browseLibrary } = await import('../frontend/server/media-library/browse');
  const scope = { view: 'saved', kind: 'video', source: 'upload', sort: 'recent' } as const;
  const digest = '2'.repeat(64), sha256 = '6'.repeat(64);
  const videoId = 'job_external_videorouter_' + digest.slice(0,40);
  const model = 'kuaishou/kling-v4.5-preview/fal', engineId = 'kling-v4-5-preview';
  const original = 'https://fixture.test/original.mp4', media = 'https://fixture.test/marketing-media/copy.mp4';
  const recipe = { schemaVersion: 1, engineId, surface: 'video', inputMode: 't2v', prompt: 'A fire brigade races up the stairs.',
    core: { resolution: '480p', durationSec: 9, audio: true }, refs: { inputs: [] } };
  const upload = { provider: 'videorouter', sourceModel: model, requestDigest: digest, sourceSha256: sha256, prompt: recipe.prompt };
  const source = { schemaVersion: 'maxvideoai-videorouter-owned-example/v1', videoAssetId: 'ma_original',
    provider: 'videorouter', providerModel: model, providerRequestDigest: digest, billing: 'external-no-maxvideoai-charge',
    job: { job_id: videoId, user_id: 'owner', engine_id: engineId, video_url: original, settings_snapshot: recipe } };
  const publication = { job_id: videoId, engine_id: engineId, status: 'completed', surface: 'video', video_url: media,
    visibility: 'public', indexable: true, settings_snapshot: recipe, prompt: recipe.prompt };
  await pg.pool.query(`CREATE TABLE app_jobs(job_id text PRIMARY KEY,user_id text,hidden boolean DEFAULT false,prompt text,
    surface text,settings_snapshot jsonb,duration_sec integer,aspect_ratio text,created_at timestamptz DEFAULT now())`);
  await pg.pool.query(readFileSync('neon/migrations/78_marketing_media.sql','utf8'));
  await pg.pool.query(`INSERT INTO media_assets(id,public_id,user_id,kind,url,source,metadata) VALUES
    ('original','ma_original','owner','video',$1,'upload',$2),
    ('copy','ma_copy','owner','video','https://fixture.test/other.mp4','upload',$2),
    ('foreign','ma_foreign','other','video',$1,'upload',$2)`, [original,upload]);
  await pg.pool.query(`INSERT INTO marketing_media(video_id,copy_id,state,source_user_id,source_fingerprint,source_snapshot,
    source_record,publication,recreation_snapshot,files,attempt_id,copied_by,permission_confirmed)
    VALUES($1,gen_random_uuid(),'ready','owner','proof','{}',$2,$3,$4,$5,gen_random_uuid(),'owner',TRUE)`,
    [videoId,source,publication,recipe,JSON.stringify([{ url: media, sourceUrl: original, sha256 }])]);
  async function asset(id = 'original', userId = 'owner') {
    const row = (await browseLibrary({ userId, scope })).assets.find(x => x.id === id);
    assert.ok(row);
    assert.ok(!row.jobId && !row.externalFalJobId);
    assert.ok(!JSON.stringify(row).includes(digest));
    return row;
  }
  assert.equal(getAssetJobHref(await asset()), '/app?from=' + videoId);
  assert.equal(getAssetJobHref(await asset('copy')), null);
  assert.equal(getAssetJobHref(await asset('foreign','other')), null);
  for (const [path, value] of [['visibility','private'], ['indexable',false], ['video_url','https://other.test/x']] as const) {
    await pg.pool.query('UPDATE marketing_media SET publication=$1', [{ ...publication, [path]: value }]);
    assert.equal(getAssetJobHref(await asset()), null);
  }
  await pg.pool.query('UPDATE marketing_media SET publication=$1', [publication]);
  for (const [status, retired, confirmed] of [['deleting',true,true], ['ready',true,true], ['ready',false,false]] as const) {
    await pg.pool.query('UPDATE marketing_media SET state=$1, tombstone=$2, permission_confirmed=$3', [status,retired,confirmed]);
    assert.equal(getAssetJobHref(await asset()), null);
  }
  await pg.pool.query("UPDATE marketing_media SET state='ready', tombstone=false, permission_confirmed=true");
  for (const change of [{ videoAssetId:'ma_copy' }, { job:{...source.job, user_id:'other'} }, { billing:'unverified' }]) {
    await pg.pool.query('UPDATE marketing_media SET source_record=$1', [{ ...source, ...change }]);
    assert.equal(getAssetJobHref(await asset()), null);
  }
  await pg.pool.query('UPDATE marketing_media SET source_record=$1', [source]);
  for (const change of [{ sourceSha256:'7'.repeat(64) }, {requestDigest:digest.slice(0,40)+'0'.repeat(24)}, {sourceModel:'other'}]) {
    await pg.pool.query("UPDATE media_assets SET metadata=$1 WHERE id='original'", [{ ...upload, ...change }]);
    assert.equal(getAssetJobHref(await asset()), null);
  }
  await pg.pool.query("UPDATE media_assets SET metadata=$1 WHERE id='original'", [upload]);
  await pg.pool.query('UPDATE marketing_media SET recreation_snapshot=$1', [{...recipe, prompt:'Changed'}]);
  assert.equal(getAssetJobHref(await asset()), null);
  await pg.pool.query('UPDATE marketing_media SET recreation_snapshot=$1', [recipe]);
  const { publishedUploadRecipes } = await import('../frontend/server/media-library/published-upload-recipes');
  const row = { type: 'asset', source: 'upload', kind: 'video', public_id: 'ma_original', display_id: 'original',
    display_url: original, metadata: upload } as BrowseRow;
  let reads = 0;
  const executor = { query: async () => { reads++; return []; } };
  const skipped = [{ metadata: {} }, { metadata: { provider: 'videorouter', requestDigest: digest } },
    { jobId: 'native' }, { outputId: 'saved' }, { trashed_at: 'yesterday' }, { kind: 'image' },
    { source: 'generated' }, { type: 'legacy' }].map(patch => ({ ...row, ...patch } as BrowseRow));
  await publishedUploadRecipes('owner', skipped, executor);
  assert.equal(reads, 0, 'ordinary pages never query marketing media');
  await publishedUploadRecipes('owner', [row, { ...row, display_id: 'copy' }], executor);
  assert.equal(reads, 1, 'batch the page into a single lookup');
  process.env.MARKETING_MEDIA_ENABLED = '0';
  assert.equal(getAssetJobHref(await asset()), null);
  assert.equal((await pg.pool.query('SELECT count(*) FROM app_jobs')).rows[0].count, '0');
});
