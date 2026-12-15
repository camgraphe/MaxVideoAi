import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { getDb } from '../frontend/src/lib/db';
import { startDisposablePostgres } from './helpers/disposable-postgres';

test('video SEO candidate creation cannot erase prior work or race a new approval', async ()=>{
  const db = await startDisposablePostgres('admin-seo-guard');
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = db.databaseUrl;
  try {
    for (const migration of ['23_video_seo_pages','24_video_seo_canonical_slug','25_video_seo_visual_context','40_video_seo_rollout_exclusions']) {
      await db.pool.query(readFileSync('neon/migrations/'+migration+'.sql','utf8'));
    }
    const {upsertVideoSeoEditorialEntry:save,getResolvedVideoSeoEditorialEntry:read,
      removeVideoSeoEditorialEntryFromRollout:remove} = await import('../frontend/server/video-seo-editorial');
    const row = { id:'test-race',seoStatus:'draft',seoTitle:'My own page',metaDescription:'Test',
      h1:'Title',videoObjectName:'Film',shortDescription:'Short',targetKeyword:'Sujet',intent:'model-demo',
      modelSlug:'wan-3',examplesSlug:'wan',canonicalSlug:'test-race-review' } as const;
    const create = ()=>save(row,null,'initial',{mode:'create'});
    const result = await Promise.allSettled([create(),create()]);
    assert.deepEqual(result.map(item=>item.status).sort(),['fulfilled','rejected']);
    const first = (await read(row.id))!;
    const custom = await save({...row,seoTitle:'Edited by a reviewer'},null,'edited',{expectedUpdatedAt:first.updatedAt});
    await assert.rejects(create(),{name:'VideoSeoConflictError'});
    await assert.rejects(save(row,null,null,{expectedUpdatedAt:first.updatedAt}),{name:'VideoSeoConflictError'});
    await remove(row.id,null);
    assert.ok((await read(row.id))?.rolloutExcluded);
    const restored = await create();
    assert.equal(restored.rolloutExcluded,false);
    assert.equal(restored.notes,'edited');
    assert.equal(restored.seoTitle,custom.seoTitle);
    await save({...row,seoStatus:'approved'},null,null,{expectedUpdatedAt:restored.updatedAt});
    await assert.rejects(save({...row,rolloutExcluded:true},null,null,{mode:'remove',expectedUpdatedAt:restored.updatedAt}),{name:'VideoSeoConflictError'});
    await assert.rejects(create(),{name:'VideoSeoConflictError'});
    assert.equal((await read(row.id))?.seoStatus,'approved');
    assert.equal((await read(row.id))?.rolloutExcluded,false);
  } finally {
    await getDb()?.end().catch(()=>undefined);
    await db.cleanup();
    if (previous===undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL=previous;
  }
});
