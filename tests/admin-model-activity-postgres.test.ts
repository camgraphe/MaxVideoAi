import assert from 'node:assert/strict';
import test from 'node:test';
import { getDb } from '../frontend/src/lib/db';
import { ensureBillingSchema } from '../frontend/src/lib/schema';
import { startDisposablePostgres } from './helpers/disposable-postgres';

test('model activity deduplicates jobs, excludes internal accounts and distinguishes unpriced attempts',async()=>{
  const db=await startDisposablePostgres('admin-models');
  const previous=process.env.DATABASE_URL;
  process.env.DATABASE_URL=db.databaseUrl;
  try {
    await ensureBillingSchema();
    const {loadModelOutcomes,loadProviderSpend,failureRate}=await import('../frontend/server/admin-model-activity');
    const {fetchEngineUsageMetrics}=await import('../frontend/server/admin-metrics/admin-metrics-engine-usage');
    const {fetchEnginePerformanceMetrics}=await import('../frontend/server/generate-metrics');
    const {resolveRange}=await import('../frontend/server/admin-metrics/admin-metrics-helpers');
    const {pool}=db;
    await pool.query(`INSERT INTO app_jobs(job_id,user_id,engine_id,engine_label,duration_sec,prompt,thumb_url,created_at,status)
      SELECT 'demo_'||n,CASE WHEN n=6 THEN 'team' ELSE 'owner' END,CASE WHEN n=8 THEN 'other' ELSE 'x' END,
      CASE WHEN n=1 THEN 'Name A' ELSE 'Name B' END,8,'Test','','2026-03-29 12:00:00Z'::timestamptz+
        CASE WHEN n=7 THEN interval '1 day' ELSE interval '1 second'*n END,
      CASE WHEN n IN (3,6,7) THEN 'failed' WHEN n=4 THEN 'cancelled' WHEN n=5 THEN 'pending' ELSE 'completed' END
      FROM generate_series(1,8) n`);
    await pool.query(`INSERT INTO app_generate_metrics(job_id,user_id,engine_id,mode,attempt_status,created_at)
      SELECT job_id,user_id,engine_id,'txt',event,created_at FROM app_jobs
      CROSS JOIN unnest(ARRAY['accepted','failed']) AS event WHERE status='failed'`);
    await pool.query(`INSERT INTO fal_queue_log(job_id,provider,engine_id,status,created_at)
      SELECT job_id,'fal',engine_id,'completed',created_at+interval '4 seconds' FROM app_jobs WHERE status='completed'`);
    await pool.query(`INSERT INTO provider_attempts(job_id,attempt_index,provider,status,provider_cost_usd)
      SELECT id,1,'fal',status,CASE WHEN job_id='demo_1' THEN .854 ELSE NULL END FROM app_jobs WHERE job_id IN ('demo_1','demo_2','demo_6','demo_8');
      INSERT INTO provider_attempts(job_id,attempt_index,provider,status,provider_cost_usd)
      SELECT id,2,'other',status,0 FROM app_jobs WHERE job_id='demo_1'`);
    const range=resolveRange('24h',undefined,new Date('2026-03-30T12:00:00Z'));
    const window={...range,excluded:['team']};
    const {models,timeline}=await loadModelOutcomes(range,window.excluded);
    assert.deepEqual(models[0],{id:'x',label:'Name B',total:5,completed:2,failed:1,canceled:1,latestFailure:'demo_3'});
    assert.equal(timeline.length,24);
    assert.equal(timeline[0].total,6);
    assert.equal(failureRate(models[0]),1/3);
    assert.equal(failureRate({completed:0,failed:0}),null);
    const spend=await loadProviderSpend(window);
    assert.deepEqual(spend[0],{id:'x',label:'Name B',available:2,attempts:3,untracked:3,amount:.854});
    assert.equal(spend[1].amount,null);
    const usage=await fetchEngineUsageMetrics(window);
    assert.equal(usage.length,2);
    assert.equal(usage.find(row=>row.engineId==='x')?.distinctUsers30d,1);
    const events=await fetchEnginePerformanceMetrics(1,window);
    assert.equal(events.find(row=>row.mode==='txt')?.acceptedCount,1);
    assert.equal(events.find(row=>row.mode==='txt')?.failedCount,1);
    assert.equal(events.find(row=>row.engineId==='x' && row.observedSampleCount)?.averageDurationMs,4000);
    const spring=await loadModelOutcomes(resolveRange('today',undefined,new Date('2026-03-29T21:59:59Z')),[]);
    assert.equal(spring.timeline.length,23);
    const daily=await loadModelOutcomes(resolveRange('7d',undefined,new Date('2026-03-30T12:00:00Z')),[]);
    assert.equal(daily.timeline.length,7);
    assert.equal(daily.timeline[5].total,7);
    assert.equal(daily.timeline[6].total,0);
  } finally {
    await getDb()?.end().catch(()=>undefined);
    await db.cleanup();
    if (previous===undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL=previous;
  }
});
