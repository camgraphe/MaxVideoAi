import assert from 'node:assert/strict';
import test from 'node:test';
import { getDb } from '../frontend/src/lib/db';
import { ensureBillingSchema } from '../frontend/src/lib/schema';
import { startDisposablePostgres } from './helpers/disposable-postgres';

test('audit pages do not drop near-simultaneous jobs and filters select before the limit',async()=>{
  const db=await startDisposablePostgres('admin-job-paging');
  const previous=process.env.DATABASE_URL;
  process.env.DATABASE_URL=db.databaseUrl;
  try {
    await ensureBillingSchema();
    const {fetchRecentJobAudits}=await import('../frontend/server/admin-job-audit');
    await db.pool.query(`INSERT INTO app_jobs(job_id,user_id,engine_id,engine_label,duration_sec,prompt,thumb_url,created_at,status,provider_job_id,surface,audio_url)
      SELECT 'demo_'||n, 'owner','engine','Test engine',8,'Test','','2026-03-29 12:00:00.003000Z'::timestamptz+floor(n/2)*interval '1 microsecond',
        CASE WHEN n<=3 THEN 'failed' ELSE 'completed' END,'provider_'||n,'audio','https://example.test/tone.wav' FROM generate_series(1,111) n`);
    await db.pool.query(`INSERT INTO app_receipts(user_id,job_id,type,amount_cents,currency) VALUES ('owner','demo_2','refund',20,'USD')`);
    let cursor:string|null=null;
    const ids:string[]=[];
    for (let page=0;page<4;page++) {
      const result=await fetchRecentJobAudits({limit:50,surface:'audio',cursor});
      for (const job of result.jobs) ids.push(job.jobId);
      cursor=result.nextCursor;
      if (!cursor) break;
    }
    assert.deepEqual(ids,Array.from({length:111},(_,i)=>'demo_'+(111-i)));
    const byProvider=await fetchRecentJobAudits({jobId:'provider_99'});
    assert.deepEqual(byProvider.jobs.map(job=>job.jobId),['demo_99']);
    assert.equal(byProvider.jobs[0]?.hasOutput,true);
    const refunded=await fetchRecentJobAudits({limit:1,outcome:'refunded_failure_resolved'});
    assert.equal(refunded.jobs[0]?.jobId,'demo_2');
    const unresolved=await fetchRecentJobAudits({outcome:'failed_action_required'});
    assert.deepEqual(unresolved.jobs.map(job=>job.jobId),['demo_3','demo_1']);
  } finally {
    await getDb()?.end().catch(()=>undefined);
    await db.cleanup();
    if (previous===undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL=previous;
  }
});
