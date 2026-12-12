import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { getDb } from '../frontend/src/lib/db';
import { createPaidGenerationTestSchema, startDisposablePostgres } from './helpers/disposable-postgres';

test('MAGI-2 settles a copied original in the owner library and records the provider cost once', async (t) => {
  assert.equal(process.env.DATABASE_URL, undefined, 'Disposable DB only');
  const db = await startDisposablePostgres('sand-ai-poll');
  const storageOrigin = 'https://magi-output.example.test';
  const previousEnvironment = process.env;
  process.env = {
    ...previousEnvironment,
    DATABASE_URL: db.databaseUrl,
    SAND_API_KEY: 'fixture-sand',
    S3_PUBLIC_BASE_URL: storageOrigin,
    DISABLE_THUMBNAIL_CAPTURE: '1',
    DISABLE_VIDEO_PREVIEWS: '1',
    DISABLE_VIDEO_KEYFRAMES: '1',
  };
  t.after(async () => {
    try { await getDb().end(); }
    finally {
      process.env = previousEnvironment;
      await db.cleanup();
    }
  });
  const { runSandAiPoll } = await import('../frontend/server/sand-ai-poll');
  const { ownedPrivateVideoWriteOptions } = await import('../frontend/server/owned-private-video-output');
  const { ensureMediaLibrarySchema } = await import('../frontend/src/lib/schema/media-library-schema');
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected network request'); });

  await createPaidGenerationTestSchema(db.pool);
  await db.pool.query('ALTER TABLE app_jobs ADD COLUMN keyframe_urls JSONB');
  await ensureMediaLibrarySchema();
  for (const migration of ['21_provider_attempts.sql', '47_generation_poll_state.sql']) {
    await db.pool.query(readFileSync(`neon/migrations/${migration}`, 'utf8'));
  }

  const jobId = 'magi-test';
  const userId = 'owner';
  const taskId = '9007199254740992';
  const owned = ownedPrivateVideoWriteOptions(userId);
  const videoUrl = `${storageOrigin}/${owned.prefix}/${owned.userId}/${jobId}.mp4`;
  const { rows: [job] } = await db.pool.query(`INSERT INTO app_jobs
    (job_id,user_id,engine_id,engine_label,provider,provider_job_id,status,duration_sec,visibility,has_audio,settings_snapshot)
    VALUES ($1,$2,'magi-2','MAGI-2','sand_ai_direct',$3,'running',4,'private',TRUE,$4) RETURNING id`,
  [jobId, userId, taskId, { sandAiOutput: { taskId, videoUrl } }]);
  await db.pool.query(`INSERT INTO provider_attempts (job_id,attempt_index,provider,provider_job_id,status)
    VALUES ($1,1,'sand_ai_direct',$2,'accepted')`, [job.id, taskId]);

  assert.equal((await runSandAiPoll({ jobId })).updates, 1);
  assert.equal((await runSandAiPoll({ jobId })).updates, 0);
  assert.equal(fetch.mock.callCount(), 0);

  const { rows: [stored] } = await db.pool.query(`SELECT j.status,j.visibility,j.video_url,j.cost_breakdown_usd,
    o.user_id AS output_owner,o.status AS output_status,COALESCE(o.storage_url,o.url) AS original_url,
    a.provider_cost_usd::float8 AS provider_cost
    FROM app_jobs j JOIN job_outputs o ON o.job_id=j.job_id AND o.kind='video'
    JOIN provider_attempts a ON a.job_id=j.id WHERE j.job_id=$1`, [jobId]);
  assert.equal(stored.status, 'completed');
  assert.equal(stored.visibility, 'private');
  assert.equal(stored.video_url, videoUrl);
  assert.equal(stored.output_owner, userId);
  assert.equal(stored.output_status, 'ready');
  assert.equal(stored.original_url, videoUrl);
  assert.equal(stored.cost_breakdown_usd.provider_cost_usd, 0.32);
  assert.equal(stored.provider_cost, 0.32);
});
