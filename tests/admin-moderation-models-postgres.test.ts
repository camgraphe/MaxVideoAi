import assert from 'node:assert/strict';
import test from 'node:test';
import { startDisposablePostgres } from './helpers/disposable-postgres';
import { readModerationModelReport } from '../frontend/server/admin-moderation-report';

test('model report includes failures beyond the publication queue without conflating cancelled, hidden and incomplete jobs', async () => {
  const db = await startDisposablePostgres('review-models');
  try {
    await db.pool.query(`CREATE TABLE app_jobs(
      job_id text, engine_id text DEFAULT 'engine', engine_label text DEFAULT 'Example', status text,
      created_at timestamptz DEFAULT now(), hidden boolean DEFAULT false, surface text DEFAULT 'image',
      settings_snapshot jsonb DEFAULT '{}', pricing_snapshot jsonb DEFAULT '{}', render_ids jsonb, video_url text
    );
    INSERT INTO app_jobs(job_id, status, created_at, hidden, surface) VALUES
      ('a','completed',now()-interval '30 minutes',false,'image'),
      ('b','failed',now()-interval '6 days',false,'image'),
      ('c','error',now()-interval '1 hour',false,'image'),
      ('d','cancelled',now()-interval '2 hours',false,'image'),
      ('e','failed',now(),true,'image'),
      ('f','failed',now()-interval '8 days',false,'image'),
      ('g','completed',now(),false,'audio'),
      ('h','running',now(),false,'image');
    UPDATE app_jobs SET render_ids = '["one","two","three"]' WHERE job_id='a';`);
    const executor = { query: async <T>(sql: string, params?: unknown[]) => (await db.pool.query(sql, params)).rows as T[] };
    const week = await readModerationModelReport('image', 7, executor);
    assert.deepEqual(week.rows, [{ engineId: 'engine', label: 'Example', total: 5, completed: 1, failed: 2, canceled: 1, latestFailure: 'c' }]);
    assert.equal((await readModerationModelReport('image', 1, executor)).rows[0].failed, 1);
    assert.equal((await readModerationModelReport('image', 30, executor)).rows[0].failed, 3);
    assert.equal((await readModerationModelReport('audio', 7, executor)).rows[0].total, 1);
  } finally { await db.cleanup(); }
});
