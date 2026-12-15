import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { getDb } from '../frontend/src/lib/db';
import { startDisposablePostgres } from './helpers/disposable-postgres';
import { adminCsvValue } from '../frontend/lib/admin/csv';
import { safeDocumentUrl } from '../frontend/lib/admin/legal-document';

test('document links and user-provided spreadsheet cells are treated as data', () => {
  assert.ok(safeDocumentUrl('/legal/terms'));
  assert.ok(safeDocumentUrl('https://example.test/terms'));
  for (const bad of ['//example.test','/\\\\example.test','javascript:alert(1)','data:,text','http://example.test']) {
    assert.equal(safeDocumentUrl(bad),false);
  }
  assert.equal(adminCsvValue('a,b"cd'),'"a,b""cd"');
  assert.equal(adminCsvValue(' =1+1'),"' =1+1");
  assert.equal(adminCsvValue('-2'),"'-2");
  assert.equal(adminCsvValue(-2),'-2');
});

test('export scope, version guards, open reviews and opt-ins agree with PostgreSQL', async () => {
  const db = await startDisposablePostgres('admin-agreements');
  const previous = process.env.DATABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.DATABASE_URL = db.databaseUrl;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  const react = createRequire(join(process.cwd(),'frontend/package.json'))('react') as {cache?: (fn:unknown) => unknown};
  const cache = react.cache;
  if (!cache) react.cache = fn => fn;
  try {
    for (const name of ['00_create_profiles','01_legal_documents','02_user_consents','109_reference_rights_reviews']) {
      await db.pool.query(await readFile('neon/migrations/'+name+'.sql','utf8'));
    }
    const { consentScope, consentCsv, consentPreview } = await import('../frontend/server/admin-consents');
    const { readLegalRegistry, updateLegalRecord } = await import('../frontend/server/admin-legal');
    const { reviewPage, selectedReferenceReview } = await import('../frontend/server/reference-rights-review');
    const { fetchMarketingOptIns, marketingPage, marketingFilters } = await import('../frontend/server/admin-marketing');
    await db.pool.query(`
      INSERT INTO user_consents(user_id,doc_key,doc_version,accepted,accepted_at,user_agent) VALUES
        (gen_random_uuid(),'terms','a',true,'2026-03-10T00:00:00Z','=2+2'),
        (gen_random_uuid(),'terms','a',false,'2026-03-10T23:59:59.999999Z','a,b'),
        (gen_random_uuid(),'terms','a',true,'2026-03-11T00:00:00Z','other'),
        (gen_random_uuid(),'cookies','a',true,'2026-03-10T00:00:00Z','other');
      INSERT INTO profiles(id,marketing_opt_in,marketing_opt_in_at)
        SELECT gen_random_uuid(), n < 221, CASE WHEN n > 20 THEN now()-n*interval '1 hour' ELSE NULL END FROM generate_series(1,270) n;
      INSERT INTO reference_rights_reviews(event_id,user_id,recorded_by,kind,case_ref,job_id,recorded_at)
        SELECT gen_random_uuid(),id,id,'rights_requested','case-'||id::text,'result',now()-interval '1 minute' FROM profiles;
      INSERT INTO reference_rights_reviews(event_id,user_id,recorded_by,kind,case_ref,job_id)
        SELECT gen_random_uuid(),user_id,user_id,'rights_verified',case_ref,job_id FROM reference_rights_reviews LIMIT 10;
    `);
    const params = new URLSearchParams({doc:'terms',from:'2026-03-10',to:'2026-03-10',columns:'standard'});
    const preview = await consentPreview(consentScope(params));
    assert.equal(preview.total,2);
    assert.equal(preview.accounts,2);
    assert.equal(preview.accepted,1);
    const standard = await consentCsv(consentScope(params));
    assert.equal(standard.split('\r\n').length,3);
    assert.ok(!standard.includes('user_agent'));
    params.delete('columns');
    assert.match(await consentCsv(consentScope(params)),/'=2\+2/);
    params.set('to','2026-03-10T00:00:00Z');
    assert.equal((await consentPreview(consentScope(params))).total,1);
    for (const date of ['oops','2026-02-29','2026-03-09']) {
      params.set('to',date);
      assert.equal(consentScope(params).invalid,true);
      await assert.rejects(consentCsv(consentScope(params)));
    }
    const original = (await readLegalRegistry()).documents[0];
    const change = { ...original, previous:original, publishedAt:new Date(original.publishedAt!) };
    assert.equal((await updateLegalRecord({...change,version:'new'}))?.publishedAt,original.publishedAt);
    assert.equal(await updateLegalRecord({...change,version:'stale'}),null);
    const first = await reviewPage(null,'',1);
    assert.equal(first.count,260);
    assert.equal((await reviewPage(null,'',3)).rows.length,60);
    const row = first.rows[0];
    assert.equal((await selectedReferenceReview(row.user_id,row.event_id))?.case_ref,row.case_ref);
    assert.equal(await selectedReferenceReview(first.rows[1].user_id,row.event_id),null);
    const closed = (await db.pool.query("SELECT case_ref FROM reference_rights_reviews WHERE kind='rights_verified' LIMIT 1")).rows[0];
    assert.equal((await reviewPage(null,closed.case_ref,1)).count,0);
    const all = await marketingPage(marketingFilters({}),1);
    assert.equal(all.count,220);
    assert.equal(all.summary.undated,20);
    const last = await marketingPage(marketingFilters({}),999);
    assert.equal(last.page,3);
    assert.deepEqual(last.rows,await fetchMarketingOptIns(marketingFilters({range:'undated'})));
    assert.equal((await fetchMarketingOptIns(marketingFilters({q:all.rows[0].userId}))).length,1);
  } finally {
    await getDb()?.end().catch(() => undefined);
    await db.cleanup();
    if (previous === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = previous;
    if (key !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY=key;
    if (!cache) delete react.cache;
  }
});
