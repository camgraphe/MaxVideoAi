import assert from 'node:assert/strict';
import test from 'node:test';
import { createPaidGenerationTestSchema, startDisposablePostgres } from './helpers/disposable-postgres';
import { storyboardImagePrompt } from '../frontend/lib/storyboard-image-prompt';
import { storyboardCuts } from '../frontend/lib/storyboard-timing';
import { buildStoryboardPrompt } from '../frontend/src/components/tools/storyboard/_lib/storyboard-prompt';
import { buildStoryboardShotPlan } from '../frontend/src/components/tools/storyboard/_lib/storyboard-shot-plan';
import { buildRecentOutputStoryboardHandoff } from '../frontend/server/media-library/output-handoff';
import { STORYBOARD_IMAGE_ENGINE_ID } from '../frontend/src/lib/storyboard-pricing';
import { prepareStoryboardOperation } from '../frontend/src/server/images/storyboard-operation';
import { saveStoryboardScript } from '../frontend/src/server/tools/storyboard-script';
import { buildStoryboardGeneratorPrompt } from '../frontend/lib/storyboard-generator-handoff';
import { storyboardSnapshot } from '../frontend/src/components/tools/storyboard/_lib/storyboard-revision';

test('a change to dialogue and cuts updates only the private review of the current ready storyboard', async t => {
  const { pool, cleanup } = await startDisposablePostgres('storyboard-script');
  t.after(cleanup);
  await createPaidGenerationTestSchema(pool);
  const execute = async <T>(sql: string, values?: readonly unknown[]) => (await pool.query(sql, [...(values ?? [])])).rows as T[];
  const description = { subject: 'At the station', action: 'Run', dialogue: 'Courier: Wait!', style: 'cinema',
    targetModel: 'seedance', layout: 'visual', frameCount: 6, durationSec: 10, orientation: 'landscape' } as const;
  const prompt = storyboardImagePrompt(buildStoryboardPrompt({ ...description, shotPlan: buildStoryboardShotPlan(description) }));
  assert.doesNotMatch(prompt, /Wait!|Courier|boundaries|10s|seconds|Shot \\d sound/);
  const script = { cuts: storyboardCuts(6), dialogue: description.dialogue, inherited: ['', description.dialogue, '', '', '', ''] };
  const creation = {
    userId: 'owner', jobSurface: 'storyboard', urls: ['mask'], facts: new Map(), outputSize: null, outputFormat: 'png',
    prompt, engineId: STORYBOARD_IMAGE_ENGINE_ID,
    body: { source: 'storyboard', metadata: { storyboard: { role: 'board' } }, storyboardScript: script },
  } as const;
  const input = { ...creation, urls: ['mask'] };
  assert.deepEqual((await prepareStoryboardOperation(input, execute)).script, script);
  await assert.rejects(prepareStoryboardOperation({ ...input, jobSurface: 'image' }, execute));
  await assert.rejects(prepareStoryboardOperation({ ...input, body: { ...input.body, storyboardScript: { cuts: storyboardCuts(4) } } }, execute));
  await pool.query(`CREATE TABLE job_outputs (job_id text, user_id text, url text, storage_url text, kind text, status text, position integer);
    INSERT INTO job_outputs VALUES('film','owner','https://fixture.test/original',NULL,'image','ready',0);`);
  const receipt = { storyboard: { role: 'board' }, storyboardScript: script, pricing: { keep: true } };
  await pool.query(`INSERT INTO app_jobs (job_id,user_id,surface,status,payment_status,prompt,settings_snapshot)
    VALUES ('film','owner','storyboard','completed','paid_wallet',$1,$2)`, [prompt, receipt]);
  const revision = { jobId: 'film', version: 0, script: { ...script, cuts: [0, 2.4, 3.5, 5, 6.5, 8, 10],
    cues: [null, { speaker: 'Eva', line: 'Last call!', sound: 'Whistle', silent: false }, null, null, null, null] } };
  assert.equal((await saveStoryboardScript('visitor', revision, execute)).status, 404);
  assert.equal((await saveStoryboardScript('owner', { ...revision, script: { cuts: storyboardCuts(4) } }, execute)).status, 422);
  await assert.rejects(saveStoryboardScript('owner', { ...revision, jobUrl: 'untrusted' }, execute));
  const results = await Promise.all([0, 1].map(() => saveStoryboardScript('owner', revision, execute)));
  assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
  const row = (await pool.query("SELECT prompt, payment_status, settings_snapshot FROM app_jobs WHERE job_id='film'")).rows[0];
  const { storyboardReview, ...rest } = row.settings_snapshot;
  assert.equal(row.payment_status, 'paid_wallet');
  assert.equal(row.prompt, prompt);
  assert.deepEqual(rest, receipt);
  const retrieved = buildRecentOutputStoryboardHandoff({ jobPrompt: prompt, storyboardScript: storyboardReview } as Parameters<typeof buildRecentOutputStoryboardHandoff>[0]);
  assert.equal(retrieved?.scriptVersion, 1);
  assert.equal(retrieved?.script?.cues?.[1]?.speaker, 'Eva');
  assert.deepEqual(retrieved?.cuts, revision.script.cuts);
  const video = buildStoryboardGeneratorPrompt({ ...storyboardSnapshot(retrieved, false), targetModel: 'happywan' });
  assert.match(video, /2\.4–3\.5 s · panel 2, row 1 col 2.*Eva: “Last call!” Sound: Whistle/);
  assert.doesNotMatch(video, /Wait!/);
  await pool.query("UPDATE job_outputs SET status='deleted'");
  assert.equal((await saveStoryboardScript('owner', { ...revision, version: 1 }, execute)).status, 404);
});
