import assert from 'node:assert/strict';
import test from 'node:test';
import { getAssetJobHref } from '../frontend/app/(core)/(workspace)/app/library/_lib/library-page-helpers';
import { startDisposablePostgres } from './helpers/disposable-postgres';

test('library details link requires the owned adopted job and its exact ready output', { timeout: 120_000 }, async (t) => {
  const pg = await startDisposablePostgres('fal-details');
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = pg.databaseUrl;
  const db = await import('../frontend/src/lib/db');
  t.after(async () => {
    await db.getDb().end();
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
    await pg.cleanup();
  });
  const schema = await import('../frontend/src/lib/schema');
  await schema.ensureAssetSchema();
  await schema.ensureMediaLibrarySchema();
  await schema.ensureMediaLibraryOrganizationSchema();
  await pg.pool.query(`
    CREATE TABLE app_jobs(job_id text PRIMARY KEY,user_id text,hidden boolean DEFAULT false,prompt text,
      surface text,settings_snapshot jsonb,duration_sec integer,aspect_ratio text,created_at timestamptz DEFAULT now());
    INSERT INTO app_jobs(job_id,user_id,surface,settings_snapshot) VALUES
      ('job_imported','owner','video','{"origin":"external_fal_import","externalImport":{"videoAssetId":"ma_adopted"}}'),
      ('job_regular','owner','video','{}');
    INSERT INTO job_outputs(id,job_id,user_id,kind,url,storage_url,position,metadata) VALUES
      ('out_imported','job_imported','owner','video','https://fixture.test/original.mp4','https://fixture.test/original.mp4',0,
        '{"origin":"external_fal_import","externalImport":{"videoAssetId":"ma_adopted"}}'),
      ('out_copy','job_imported','owner','video','https://fixture.test/copy.mp4','https://fixture.test/copy.mp4',1,
        '{"origin":"external_fal_import","externalImport":{"videoAssetId":"ma_adopted"}}'),
      ('out_regular','job_regular','owner','video','https://fixture.test/regular.mp4','https://fixture.test/regular.mp4',0,'{}');
    INSERT INTO media_assets(id,public_id,user_id,kind,url,source,source_job_id,source_output_id,metadata) VALUES
      ('adopted','ma_adopted','owner','video','https://fixture.test/original.mp4','upload','job_imported','out_imported','{}'),
      ('unlinked','ma_unlinked','owner','video','https://fixture.test/unlinked.mp4','upload',null,null,'{}'),
      ('copied','ma_copied','owner','video','https://fixture.test/copy.mp4','upload','job_imported','out_copy',
        '{"origin":"external_fal_import","externalImport":{"videoAssetId":"ma_adopted"}}'),
      ('regular','ma_regular','owner','video','https://fixture.test/regular.mp4','upload','job_regular','out_regular','{}'),
      ('foreign','ma_foreign','other','video','https://fixture.test/original.mp4','upload','job_imported','out_imported',
        '{"origin":"external_fal_import","externalImport":{"videoAssetId":"ma_adopted"}}');
  `);
  const { browseLibrary } = await import('../frontend/server/media-library/browse');
  const scope = { view: 'saved', kind: 'video', source: 'upload', sort: 'recent' } as const;
  const page = await browseLibrary({ userId: 'owner', scope });
  const adopted = page.assets.find(asset => asset.id === 'adopted')!;
  assert.equal(adopted.source, 'upload');
  assert.equal(adopted.jobId, 'job_imported');
  assert.equal(adopted.externalFalJobId, 'job_imported');
  assert.equal(getAssetJobHref(adopted), '/app?job=job_imported');
  for (const assetId of ['unlinked', 'copied', 'regular']) {
    const asset = page.assets.find(item => item.id === assetId)!;
    assert.ok(asset);
    assert.equal(asset.externalFalJobId, undefined);
    assert.equal(getAssetJobHref(asset), null);
  }
  const foreign = (await browseLibrary({ userId: 'other', scope })).assets[0];
  assert.equal(foreign.externalFalJobId, undefined);
  assert.equal(getAssetJobHref(foreign), null);
  await pg.pool.query("UPDATE job_outputs SET status='deleted' WHERE id='out_imported'");
  const removed = (await browseLibrary({ userId: 'owner', scope })).assets.find(asset => asset.id === 'adopted')!;
  assert.equal(removed.externalFalJobId, undefined);
  assert.equal(getAssetJobHref(removed), null);
});
