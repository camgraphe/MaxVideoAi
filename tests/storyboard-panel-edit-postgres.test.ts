import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { createPaidGenerationTestSchema, startDisposablePostgres } from './helpers/disposable-postgres';
import { buildStoryboardPrompt } from '../frontend/src/components/tools/storyboard/_lib/storyboard-prompt';
import { storyboardRevisionPrompt, storyboardSnapshot } from '../frontend/src/components/tools/storyboard/_lib/storyboard-revision';
import { buildRecentOutputStoryboardHandoff } from '../frontend/server/media-library/output-handoff';
import { STORYBOARD_IMAGE_ENGINE_ID } from '../frontend/src/lib/storyboard-pricing';
import { prepareOpenAIImageReferenceContext } from '../frontend/src/server/images/openai-image-references';
import { prepareStoryboardOperation } from '../frontend/src/server/images/storyboard-operation';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import { executeOpenAIImageGeneration, type OpenAIImageExecutionParams } from '../frontend/src/server/images/openai-image-execution';
import { recoverOpenAIImageResult } from '../frontend/src/server/images/openai-image-output-recovery';
import { extractStoryboardGeneratorDraftFromPrompt } from '../frontend/lib/storyboard-generator-handoff';

test('private panel edits and continuations verify originals before billing and survive a storage retry', async t => {
  const { pool, cleanup } = await startDisposablePostgres('storyboard-patch');
  t.after(cleanup);
  await createPaidGenerationTestSchema(pool);
  await pool.query(readFileSync('neon/migrations/95_openai_image_results.sql', 'utf8'));
  await pool.query(`CREATE TABLE job_outputs (job_id text, user_id text, url text, storage_url text, kind text, status text, position integer);
    CREATE TABLE user_assets (user_id text, url text, mime_type text, size_bytes bigint, width integer, height integer);
    CREATE TABLE media_assets (user_id text, url text, mime_type text, size_bytes bigint, width integer, height integer,
      kind text, status text, deleted_at timestamptz);`);
  const prompt = buildStoryboardPrompt({ subject: 'Secret courier', action: 'Run', orientation: 'landscape',
    frameCount: 6, durationSec: 10, layout: 'visual', style: 'cinema', targetModel: 'seedance' });
  const board = storyboardSnapshot(extractStoryboardGeneratorDraftFromPrompt(prompt), false);
  const url = 'https://storage.example.test/renders/images/owner/original.png';
  await pool.query(`INSERT INTO app_jobs (job_id,user_id,surface,status,payment_status,prompt,settings_snapshot)
      VALUES ('original','owner','storyboard','completed','paid_wallet',$1,$2),
      ('edit','owner','storyboard','pending','paid_wallet',$1,'{}')`, [prompt, {
        storyboard: { role: 'board' }, storyboardSequence: { rootJobId: 'root', number: 2, startSec: 6, previousJobId: 'root' },
      }]);
  await pool.query("INSERT INTO job_outputs VALUES('original','owner','other',$1,'image','ready',0)", [url]);
  const dimensions = { width: 1920, height: 800 };
  const make = async (background: string) => sharp({ create: { ...dimensions, channels: 3, background } }).png().toBuffer();
  const original = await make('#22dd33');
  let originalBytes = original;
  const deps = {
    queryFn: async <T>(sql: string, values?: readonly unknown[]) => (await pool.query(sql, [...(values ?? [])])).rows as T[],
    readOriginalFn: async (key: string) => { assert.equal(key, 'renders/images/owner/original.png'); return originalBytes; },
    ownedKeyFn: ({ userId, url: input }: { userId: string; url: string }) =>
      input === url && userId === 'owner' ? new URL(input).pathname.slice(1) : null,
    signFn: async () => 'https://storage.example.test/signed-original',
  };
  const references = await prepareOpenAIImageReferenceContext({
    userId: 'owner', storyboard: { role: 'edit', fingerprint: true }, urls: [url],
  }, deps);
  const operation = { kind: 'edit', parentJobId: 'original', panels: [2, 5] } as const;
  const edit = storyboardRevisionPrompt(board, 'Red bag');
  const input: Parameters<typeof prepareStoryboardOperation>[0] = {
    userId: 'owner', body: { jobId: 'edit', source: 'storyboard_edit', storyboardOperation: { ...operation, panels: [2, 5] } },
    prompt: edit, engineId: STORYBOARD_IMAGE_ENGINE_ID, jobSurface: 'storyboard', urls: [url],
    outputSize: dimensions, outputFormat: 'png', facts: references.storedAssetInfoByUrl,
  };
  const { sequence, patch: previousFormat } = await prepareStoryboardOperation(input, deps.queryFn);
  assert.ok(previousFormat && !previousFormat.render);
  const { patch } = await prepareStoryboardOperation({ ...input,
    body: { ...input.body, storyboardOperation: { ...operation, panels: [2, 5], render: 'selection' } },
  }, deps.queryFn);
  assert.ok(patch?.render);
  const { width, height } = patch.render;
  assert.ok(width * height < dimensions.width * dimensions.height);
  const generated = await sharp({ create: { width, height, channels: 3, background: '#ee1100' } })
    .composite([{ input: { create: { width, height:height / 2, channels:3, background:'#dd0022' } }, left:0, top:height / 2 }])
    .png().toBuffer();
  assert.deepEqual(sequence, { rootJobId: 'root', number: 2, startSec: 6, previousJobId: 'root', revisesJobId: 'original', panels: [2, 5] });
  const next = await prepareStoryboardOperation({ ...input,
    urls: ['template', url], body: { source: 'storyboard', metadata: { storyboard: { role: 'board' } },
      storyboardOperation: { kind: 'continue', parentJobId: 'original' } }, prompt,
  }, deps.queryFn);
  assert.deepEqual(next.sequence, { rootJobId: 'root', number: 3, startSec: 16, previousJobId: 'original' });
  assert.equal(next.patch, undefined);
  const history = buildRecentOutputStoryboardHandoff({ jobPrompt: prompt, storyboardSequence: { ...next.sequence, url } } as any);
  assert.deepEqual(history?.sequence, next.sequence);
  for (const change of [
    { userId: 'other' }, { jobSurface: 'image' }, { outputFormat: 'jpeg' }, { urls: [url + '.thumbnail'] },
    { outputSize: { width: 1024, height: 1024 } }, { prompt: edit.replace('Use 6', 'Use 8') },
    { body: { ...input.body, storyboardOperation: { kind: 'continue', parentJobId: 'original' } } },
    ...[undefined, [1, 2, 3, 4, 5], [2, 7]].map(panels => ({
      body: { ...input.body, storyboardOperation: { ...operation, panels, render: 'selection' } },
    })),
    ...[[], [7], [0], [1, 1], [1.5], [5, 2], null].map(panels => ({ body: { ...input.body, storyboardOperation: { ...operation, panels } } })),
  ]) {
    await assert.rejects(prepareStoryboardOperation({ ...input, ...change } as typeof input, deps.queryFn),
      { code: 'storyboard_operation_invalid' });
  }
  await pool.query("UPDATE job_outputs SET status='deleted'");
  await assert.rejects(prepareStoryboardOperation(input, deps.queryFn), { code: 'storyboard_operation_invalid' });
  await pool.query("UPDATE job_outputs SET status='ready'");
  const engineEntry = getFalEngineById(STORYBOARD_IMAGE_ENGINE_ID)!;
  let submissions = 0, uploads = 0, preparations = 0, completions = 0;
  let accepted: Buffer | undefined;
  const storage = {
    ...deps,
    uploadFn: async ({ data }: { data: Buffer }) => {
      if (++uploads === 1) throw new Error('Temporary write error');
      accepted = data;
      return { ...dimensions, mime: 'image/png', url: url.replace('original', 'edited') };
    },
    renditionsFn: async ({ data }: { data: Buffer }) => {
      assert.deepEqual(data, accepted);
      preparations++;
      return { thumbUrl: 'https://storage.example.test/edited.webp' };
    },
    completeFn: async () => {
      completions++;
      await pool.query("UPDATE app_jobs SET status='completed' WHERE job_id='edit'");
      return { heroThumb: null };
    },
  };
  const params = {
    userId: 'owner', jobId: 'edit', engine: engineEntry.engine, engineEntry, jobSurface: 'storyboard', mode: 'i2i',
    numImages: 1, imagePaymentStatus: 'paid_wallet', outputFormat: 'png', quality: 'medium', complexity: 'high',
    resolution: 'custom', customImageSize: dimensions, effectivePrompt: edit, combinedImageUrls: [url],
    preparedReferenceUrls: references.preparedReferenceUrls, pricing: { totalCents: 8, currency: 'USD' }, storyboardPatch: patch,
  } as OpenAIImageExecutionParams;
  await assert.rejects(executeOpenAIImageGeneration(params, {
    ...storage, assertAvailableFn: () => undefined,
    generateFn: async (mode, payload) => {
      submissions++;
      assert.equal(mode, 'i2i');
      assert.equal(payload.size, `${width}x${height}`);
      assert.equal(payload.n, 1);
      assert.deepEqual(payload.images, [{ image_url: 'https://storage.example.test/signed-original' }]);
      assert.match(payload.prompt, /Output row 1, column 1 replaces source frame 2/);
      assert.match(payload.prompt, /Output row 2, column 1 replaces source frame 5/);
      assert.match(payload.prompt, /Red bag/);
      assert.doesNotMatch(payload.prompt, /complete sheet|10s|Shot boundaries|Edit the attached storyboard/);
      return { requestId: 'request', body: { data: [{ b64_json: generated.toString('base64') }] } };
    },
    ambiguousFn: async () => undefined, failFn: async () => { throw new Error('An accepted response must not refund'); },
  }), { code: 'provider_outcome_ambiguous' });
  const saved = (await pool.query('SELECT state,completion_context FROM app_openai_image_results')).rows[0];
  assert.equal(saved.state, 'received');
  assert.deepEqual(saved.completion_context.storyboardPatch, patch);
  assert.doesNotMatch(JSON.stringify(saved.completion_context), /Secret courier|signed-original|https:/);
  assert.equal(await recoverOpenAIImageResult('edit', 'foreign', storage), null);
  originalBytes = generated;
  await assert.rejects(recoverOpenAIImageResult('edit', 'owner', storage), /patch source/);
  assert.equal(uploads, 1);
  originalBytes = original;
  const recovered = await recoverOpenAIImageResult('edit', 'owner', storage);
  assert.equal(recovered?.images[0].thumbUrl, 'https://storage.example.test/edited.webp');
  const result = await sharp(accepted!).removeAlpha().raw().toBuffer();
  assert.equal(result[0], 0x22);
  assert.equal(result[3 * 800], 0xee);
  assert.equal(result[3 * 1600], 0x22);
  assert.equal(result[3 * (1920 * 440 + 800)], 0xdd);
  assert.equal(await recoverOpenAIImageResult('edit', 'owner', storage), null);
  assert.deepEqual([submissions, uploads, preparations, completions], [1, 2, 1, 1]);
});
