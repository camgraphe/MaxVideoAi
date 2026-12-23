import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { createPaidGenerationTestSchema, startDisposablePostgres } from './helpers/disposable-postgres';
import { storyboardImagePrompt } from '../frontend/lib/storyboard-image-prompt';
import { storyboardSampleSheet } from '../frontend/lib/storyboard-sample-sheet';
import { storyboardOpeningCrop } from '../frontend/lib/storyboard-opening';
import { buildStoryboardPrompt } from '../frontend/src/components/tools/storyboard/_lib/storyboard-prompt';
import { buildStoryboardShotPlan } from '../frontend/src/components/tools/storyboard/_lib/storyboard-shot-plan';
import { exportStoryboardOpening } from '../frontend/src/server/tools/storyboard-frame';

test('a saved board yields one independently identified crop only for its owner, without another job', async t => {
  const { pool, cleanup } = await startDisposablePostgres('storyboard-frame');
  t.after(cleanup);
  await createPaidGenerationTestSchema(pool);
  const prompt = (count: 6 | 8, orientation: 'portrait' | 'landscape', layout: 'visual' | 'annotated' = 'visual') => {
    const brief = { subject: 'At the station', action: 'Run', dialogue: '', style: 'cinema', targetModel: 'seedance',
      layout, frameCount: count, durationSec: count === 6 ? 10 : 15, orientation } as const;
    return storyboardImagePrompt(buildStoryboardPrompt({ ...brief, shotPlan: buildStoryboardShotPlan(brief) }));
  };
  const id = 'story';
  const userId = 'owner';
  const assetId = 'ma_' + 'b'.repeat(32);
  const original = 'https://fixture.test/original.png';
  const url = 'https://fixture.test/crop.png';
  await pool.query(`CREATE TABLE job_outputs (job_id text, user_id text, url text, storage_url text, kind text, status text, position integer);
    INSERT INTO job_outputs VALUES('story','owner','https://fixture.test/original.png',NULL,'image','ready',0);`);
  const receipt = { storyboard: { role: 'board' }, pricing: { keep: true } };
  await pool.query(`INSERT INTO app_jobs (job_id,user_id,surface,status,payment_status,prompt,settings_snapshot)
    VALUES ('story','owner','storyboard','completed','paid_wallet',$1,$2)`, [prompt(6, 'landscape'), receipt]);
  const signal = new AbortController().signal;
  let input = await readFile('frontend/public' + storyboardSampleSheet(6, false).src);
  let frame: Buffer = Buffer.alloc(0);
  let width = 0, height = 0, reads = 0, stores = 0;
  let deletedDuringRead = false;
  const deps: NonNullable<Parameters<typeof exportStoryboardOpening>[3]> = {
    queryFn: async <T>(sql: string, values?: readonly unknown[]) => (await pool.query(sql, [...(values ?? [])])).rows as T[],
    ownedKeyFn: options => options.userId === userId && options.url === original ? 'owner/original.png' : null,
    readOriginalFn: async (key, options) => {
      assert.equal(key, 'owner/original.png');
      assert.ok(options?.maxBytes && options.signal);
      reads++;
      if (deletedDuringRead) await pool.query("UPDATE job_outputs SET status = 'deleted'");
      return input;
    },
    storeFn: async options => {
      assert.equal(options.userId, userId);
      assert.equal(options.declaredMime, 'image/png');
      stores++;
      frame = options.bytes;
      const meta = await sharp(frame).metadata();
      width = meta.width!;
      height = meta.height!;
      return { assetId: 'legacy', width, height, sizeBytes: frame.length, mimeType: 'image/png', previewUrl: null };
    },
    loadFn: async options => {
      assert.deepEqual(options, { userId, assetId: 'legacy' });
      return { url, width, height, sizeBytes: frame.length, mimeType: 'image/png', assetId: 'legacy', canonicalAssetId: assetId, thumbUrl: null };
    },
  };
  const run = (user = userId) => exportStoryboardOpening(user, { jobId: id }, signal, deps);
  for (const extra of [{ url: original }, { frameCount: 6 }, { panel: 1 }, { jobId: '../hidden' }]) {
    await assert.rejects(exportStoryboardOpening(userId, { jobId: id, ...extra }, signal, deps));
  }
  assert.equal((await run('other')).status, 404);
  await pool.query('UPDATE app_jobs SET hidden = true');
  assert.equal((await run()).status, 404);
  await pool.query('UPDATE app_jobs SET hidden = false, prompt = $1', [prompt(6, 'landscape', 'annotated')]);
  assert.equal((await run()).status, 422);
  assert.equal(reads, 0);
  await pool.query('UPDATE app_jobs SET prompt = $1', [prompt(6, 'landscape')]);
  const result = await run();
  assert.equal(result.status, 200);
  assert.deepEqual(result.frame, { url, width, height, thumbUrl: null, ref: { type: 'asset', assetId, kind: 'image' } });
  assert.equal(stores, 1);
  const { crop } = storyboardOpeningCrop(storyboardSampleSheet(6, false), 6, false)!;
  const expected = await sharp(input).extract(crop).raw().toBuffer();
  assert.ok(expected.equals(await sharp(frame).raw().toBuffer()));
  await pool.query('UPDATE app_jobs SET prompt = $1', [prompt(8, 'portrait')]);
  assert.equal((await run()).status, 422);
  assert.equal(stores, 1);
  input = await readFile('frontend/public' + storyboardSampleSheet(8, true).src);
  assert.equal((await run()).status, 200);
  assert.deepEqual([width, height], [306, 544]);
  deletedDuringRead = true;
  assert.equal((await run()).status, 409);
  assert.equal((await run()).status, 404);
  assert.equal(stores, 2);
  const jobs = await pool.query('SELECT job_id, settings_snapshot, payment_status FROM app_jobs');
  assert.deepEqual(jobs.rows, [{ job_id: id, settings_snapshot: receipt, payment_status: 'paid_wallet' }]);
});
