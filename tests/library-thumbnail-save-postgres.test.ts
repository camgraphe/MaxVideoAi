import assert from 'node:assert/strict';
import test from 'node:test';
import { startDisposablePostgres } from './helpers/disposable-postgres';

test('saving a generated video prefers a real poster to frame artwork and preserves the exact saved original', async t => {
  const pg = await startDisposablePostgres('library-poster');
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
  await schema.ensureMediaLibrarySchema();
  await schema.ensureAssetSchema();
  await pg.pool.query('CREATE TABLE app_jobs(job_id text PRIMARY KEY,user_id text,hidden boolean DEFAULT false)');
  const { ensureReusableAsset } = await import('../frontend/server/media-library/assets');
  const { resolveReusableAssetThumbUrl } = await import('../frontend/server/media-library/asset-resolvers');
  const url = 'https://storage.test/source.mp4';
  const copy = 'https://storage.test/saved.mp4';
  const poster = 'https://storage.test/extracted.jpg';
  const late = 'https://storage.test/late.jpg';
  const empty = '/assets/frames/thumb-16x9.svg';
  await pg.pool.query(`INSERT INTO app_jobs VALUES ('job','alice',false),('foreign','bob',false)`);
  await pg.pool.query(`INSERT INTO job_outputs(id,job_id,user_id,kind,url,thumb_url,position)
    VALUES ('clip','job','alice','video',$1,$2,0),('sibling','job','alice','video',$1,$3,1),
    ('foreign-clip','foreign','bob','video',$1,$3,0)`,[url,empty,late]);
  const input = { userId:'alice', kind:'video' as const, url, source:'saved_job_output', sourceJobId:'job',
    sourceOutputId:'clip', thumbUrl:empty, metadata:{mcpGenerated:true,custom:42,thumbUrl:empty} };
  let copies = 0;
  const save = () => ensureReusableAsset(input, {copyRemoteMediaFn:async () => {
    copies++;
    return {url:copy,thumbUrl:poster,width:800,height:450,mimeType:'video/mp4',sizeBytes:400};
  }});
  const saved = await save();
  assert.equal(saved.thumbUrl,poster);
  assert.equal(saved.metadata.thumbUrl,poster);
  assert.equal(saved.url,copy);
  const read = async () => (await pg.pool.query(`SELECT m.url,m.thumb_url,m.metadata->>'thumbUrl' AS meta,
    m.metadata->>'custom' AS custom,u.metadata->>'thumbUrl' AS mirror FROM media_assets m
    JOIN user_assets u ON u.user_id=m.user_id AND u.asset_id=m.id WHERE m.id=$1`,[saved.id])).rows[0];
  const expected = (thumb:string) => ({url:copy,thumb_url:thumb,meta:thumb,mirror:thumb,custom:'42'});
  assert.deepEqual(await read(),expected(poster));
  await pg.pool.query("UPDATE job_outputs SET thumb_url=$1 WHERE id='clip'",[late]);
  await save();
  assert.deepEqual(await read(),expected(poster),'a working saved poster wins over a later job thumbnail');
  await pg.pool.query("UPDATE media_assets SET thumb_url=$1,metadata=jsonb_set(metadata,'{thumbUrl}',to_jsonb($1::text)) WHERE id=$2",[empty,saved.id]);
  await pg.pool.query("UPDATE user_assets SET metadata=jsonb_set(metadata,'{thumbUrl}',to_jsonb($1::text)) WHERE asset_id=$2",[empty,saved.id]);
  assert.equal((await save()).thumbUrl,late);
  assert.deepEqual(await read(),expected(late),'the exact owned output repairs both saved readers');
  assert.equal(copies,1);
  for (const patch of [{sourceOutputId:'absent'}, {sourceOutputId:'foreign-clip'}, {sourceJobId:'other'}, {normalizedUrl:copy}]) {
    assert.equal(await resolveReusableAssetThumbUrl({...input, normalizedUrl:url, ...patch}),null);
  }
  await assert.rejects(ensureReusableAsset({...input,userId:'bob'}),/OUTPUT_NOT_FOUND/);
});
