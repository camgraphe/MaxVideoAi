import assert from 'node:assert/strict';
import test from 'node:test';
import { startDisposablePostgres } from './helpers/disposable-postgres';
import { fetchPublicBenchmarkLatency, type BenchmarkQuery } from '../frontend/server/benchmark-lab-metrics';
import { ADMIN_EXCLUDED_USER_IDS } from '../frontend/lib/admin/exclusions';
import type { FalEngineEntry } from '../frontend/src/config/falEngines';

const engines = [{ id: 'kling-3-pro', modelSlug: 'kling-3-pro',
  engine: { id: 'kling-3-pro', modes: ['t2v'] }, modes: [] }] as unknown as FalEngineEntry[];

test('public latency uses eligible immutable delivery samples and survives later job repairs', { timeout: 90_000 }, async (t) => {
  const db = await startDisposablePostgres('benchmark-delivery');
  t.after(() => db.cleanup());
  const queryFn: BenchmarkQuery = async (sql, params) => (await db.pool.query(sql, params ? [...params] : [])).rows;
  await db.pool.query(`
    CREATE TABLE app_jobs(job_id text PRIMARY KEY, engine_id text, user_id text, status text,
      surface text DEFAULT 'video', video_url text DEFAULT 'ready.mp4', created_at timestamptz, updated_at timestamptz);
    CREATE TABLE generation_timing_samples(job_id text PRIMARY KEY, engine_id text, started_at timestamptz,
      completed_at timestamptz, source text, provider_duration_ms double precision);
    INSERT INTO app_jobs
      SELECT 'valid-' || i, 'kling-3-pro', 'user-' || i % 5, 'completed', 'video', 'ready.mp4',
        NOW()-INTERVAL '1 day', NOW()-INTERVAL '1 hour' FROM generate_series(1,30) i;
    INSERT INTO generation_timing_samples
      SELECT job_id, engine_id, created_at, created_at + INTERVAL '2 minutes', 'job_completion', 5000 FROM app_jobs;
  `);
  const first = await fetchPublicBenchmarkLatency({ queryFn, databaseConfigured: true, engines });
  assert.equal(first.rows.length, 1);
  assert.equal(first.rows[0].medianDurationMs, 120_000, 'application delivery time, not mutable updates or provider-only execution');
  assert.equal(first.rows[0].p90DurationMs, 120_000);
  await db.pool.query("UPDATE app_jobs SET updated_at=NOW(),video_url='repaired.mp4'");
  assert.deepEqual(await fetchPublicBenchmarkLatency({ queryFn, databaseConfigured: true, engines }), first);

  // Completed jobs without trustworthy delivery evidence must not cross the threshold.
  await db.pool.query("DELETE FROM generation_timing_samples WHERE job_id='valid-30'");
  await db.pool.query(`INSERT INTO app_jobs
    SELECT 'unmeasured-' || i,'kling-3-pro','user-' || i % 5,'completed','video','ready.mp4',
      NOW()-INTERVAL '1 day',NOW() FROM generate_series(1,40) i;
    INSERT INTO generation_timing_samples
      SELECT job_id,engine_id,created_at,created_at+INTERVAL '10 minutes','provider_completion',NULL
      FROM app_jobs WHERE job_id LIKE 'unmeasured-%';`);
  assert.deepEqual((await fetchPublicBenchmarkLatency({ queryFn, databaseConfigured: true, engines })).rows, []);

  await db.pool.query(`INSERT INTO generation_timing_samples
    SELECT job_id,engine_id,created_at,created_at+INTERVAL '2 minutes','job_completion',NULL
    FROM app_jobs WHERE job_id='valid-30'`);
  // An administrator's traffic is excluded even when it would supply user five.
  await db.pool.query("UPDATE app_jobs SET user_id=$1 WHERE user_id='user-0'", [ADMIN_EXCLUDED_USER_IDS[0]]);
  assert.deepEqual((await fetchPublicBenchmarkLatency({ queryFn, databaseConfigured: true, engines })).rows, []);
  await db.pool.query("UPDATE app_jobs SET user_id='user-1' WHERE user_id=$1", [ADMIN_EXCLUDED_USER_IDS[0]]);
  assert.deepEqual((await fetchPublicBenchmarkLatency({ queryFn, databaseConfigured: true, engines })).rows, [], '30 samples but only four people');
  await db.pool.query("UPDATE app_jobs SET user_id='user-0' WHERE job_id='valid-30'");
  assert.equal((await fetchPublicBenchmarkLatency({ queryFn, databaseConfigured: true, engines })).rows.length, 1);

  await db.pool.query("UPDATE generation_timing_samples SET completed_at=NOW()-INTERVAL '31 days',started_at=NOW()-INTERVAL '32 days' WHERE job_id='valid-30'");
  assert.deepEqual((await fetchPublicBenchmarkLatency({ queryFn, databaseConfigured: true, engines })).rows, [], 'old delivery does not count toward the rolling window');
  await db.pool.query("UPDATE generation_timing_samples SET completed_at=NOW()+INTERVAL '1 day' WHERE job_id='valid-30'");
  assert.deepEqual((await fetchPublicBenchmarkLatency({ queryFn, databaseConfigured: true, engines })).rows, [], 'future delivery is invalid');
});

test('comparison median starts at ten deliveries from three users and P90 still needs thirty from five', { timeout: 90_000 }, async (t) => {
  const db = await startDisposablePostgres('compare-median');
  t.after(() => db.cleanup());
  const queryFn: BenchmarkQuery = async (sql, params) => (await db.pool.query(sql, params ? [...params] : [])).rows;
  await db.pool.query(`
    CREATE TABLE app_jobs(job_id text PRIMARY KEY, user_id text, status text, surface text, video_url text);
    CREATE TABLE generation_timing_samples(job_id text PRIMARY KEY, engine_id text, started_at timestamptz,
      completed_at timestamptz, source text);
    INSERT INTO app_jobs SELECT i::text,'user-' || i % 3,'completed','video','ready.mp4' FROM generate_series(1,30) i;
    INSERT INTO generation_timing_samples
      SELECT job_id,'kling-3-pro',NOW()-INTERVAL '2 minutes',NOW()-INTERVAL '1 minute','job_completion' FROM app_jobs;
  `);
  const fetch = (includeMedianOnly = true) => fetchPublicBenchmarkLatency({ queryFn, databaseConfigured: true, engines, includeMedianOnly });
  const sample = async (count: number, users: number) => {
    await db.pool.query("UPDATE app_jobs SET user_id='user-' || job_id::int % $1, status=CASE WHEN job_id::int <= $2 THEN 'completed' ELSE 'failed' END", [users, count]);
    const snapshot = await fetch();
    assert.equal(snapshot.status, 'available');
    return snapshot;
  };
  assert.equal((await sample(9, 3)).medianOnly, undefined);
  assert.equal((await sample(30, 2)).medianOnly, undefined);
  const ten = await sample(10, 3);
  assert.deepEqual(ten.rows, []);
  assert.deepEqual(ten.medianOnly, [{ engineId: 'kling-3-pro', modelSlug: 'kling-3-pro',
    medianDurationMs: 60000, p90DurationMs: null, sampleSize: 10, asOf: ten.asOf }]);
  assert.equal((await fetch(false)).medianOnly, undefined);
  await db.pool.query("UPDATE app_jobs SET user_id=$1 WHERE job_id='1'", [ADMIN_EXCLUDED_USER_IDS[0]]);
  assert.equal((await fetch()).medianOnly, undefined);
  assert.equal((await sample(29, 5)).medianOnly?.[0].sampleSize, 29);
  assert.equal((await sample(30, 4)).medianOnly?.[0].sampleSize, 30);
  const full = await sample(30, 5);
  assert.equal(full.rows[0].p90DurationMs, 60000);
  assert.equal(full.medianOnly, undefined);
});
