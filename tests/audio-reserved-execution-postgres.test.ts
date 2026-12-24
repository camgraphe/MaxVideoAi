import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';
import { createPaidGenerationTestSchema, missingDisposablePostgresCommand, startDisposablePostgres } from './helpers/disposable-postgres';
import { prepareAudioRun, assertExpectedAudioQuote } from '../frontend/src/server/audio/prepare-audio';

const requireFrontend = createRequire(resolve('frontend/package.json'));
const userId = '00000000-0000-4000-8000-000000000062';

test('web Audio still reserves once then executes the same runtime, preserving original output and exact failure refund', { timeout: 60_000 }, async t => {
  const missing = missingDisposablePostgresCommand();
  if (missing) return t.skip(`${missing} is unavailable`);
  const database = await startDisposablePostgres('audio-web-seam');
  const folder = mkdtempSync(join(tmpdir(), 'audio-web-seam-'));
  const previousUrl = process.env.DATABASE_URL;
  const prepared = await prepareAudioRun({ pack: 'song', prompt: 'Warm acoustic folk', lyrics: '[Verse]\nKeep these words' }, userId, {
    env: { FAL_KEY: 'fixture' }, pricingPolicy: { loadOverrides: async () => ({ status: 'loaded', rules: [], routingRules: [] }) },
  });
  const fixture = {
    prepared,
    assertExpectedAudioQuote,
    submitted: 0,
    persistCalls: 0,
    outputCalls: 0,
    rejectVoice: null as null | 'submit' | 'result',
    requestId: randomUUID(),
    outputFailure: false,
    failed: false,
    beforePersist: null as null | ((jobId: string) => Promise<void>),
  };
  const globals = globalThis as typeof globalThis & { __audioWebFixture?: typeof fixture };
  globals.__audioWebFixture = fixture;
  t.mock.method(globalThis, 'fetch', async (url: URL | string, options?: RequestInit) => {
    assert.equal(String(url), 'https://queue.fal.run/elevenlabs/tts/eleven-v4');
    assert.equal(options?.method, 'POST');
    const input = JSON.parse(String(options?.body));
    assert.equal(input.voice, 'CwhRBWXzGAHq8TQ4Fs17');
    assert.equal('speed' in input || 'voice_setting' in input, false);
    fixture.submitted++;
    if (fixture.rejectVoice === 'submit') return Response.json({ detail: [
      { loc: ['body', 'voice'], type: 'value_error', msg: 'PRIVATE', input: 'PRIVATE' },
    ] }, { status: 422 });
    return Response.json({ request_id: fixture.requestId }, { status: 202 });
  });
  let end: (() => Promise<void>) | undefined = undefined;
  t.after(async () => { await end?.(); if (previousUrl === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = previousUrl;
    delete globals.__audioWebFixture; rmSync(folder, { recursive: true, force: true }); await database.cleanup(); });
  await createPaidGenerationTestSchema(database.pool);
  await database.pool.query(`CREATE TABLE job_outputs (
    id text PRIMARY KEY, job_id text NOT NULL, user_id text, kind text NOT NULL,
    url text NOT NULL, storage_url text, thumb_url text, preview_url text, mime_type text,
    width integer, height integer, duration_sec double precision, position integer NOT NULL,
    status text NOT NULL, metadata jsonb, updated_at timestamptz DEFAULT now(),
    UNIQUE(job_id,kind,position)
  )`);
  await database.pool.query('ALTER TABLE app_jobs ALTER COLUMN duration_sec SET NOT NULL');
  await database.pool.query('CREATE TABLE profiles(id uuid PRIMARY KEY,preferred_currency text)');
  await database.pool.query("INSERT INTO profiles VALUES ($1,'usd')", [userId]);
  await database.pool.query("INSERT INTO app_receipts(user_id,type,amount_cents,currency) VALUES ($1,'topup',1000,'USD')", [userId]);
  const output = join(folder, 'audio.cjs');
  const mocks: Record<string, string> = {
    './prepare-audio': `export const assertExpectedAudioQuote=globalThis.__audioWebFixture.assertExpectedAudioQuote; export const assertAudioProviderConfigured=()=>{}; export async function prepareAudioRun(){ return globalThis.__audioWebFixture.prepared; }`,
    '@/lib/fal-client': `
      import { ValidationError } from '@fal-ai/client';
      function checkRead(model, options) {
        if (model !== 'elevenlabs/tts/eleven-v4' || options.requestId !== globalThis.__audioWebFixture.requestId) throw new Error('Wrong Eleven queue identity');
      }
      export function getFalClient() {
        return { queue: {
          subscribeToStatus: async (model, options) => { checkRead(model, options); },
          result: async (model, options) => {
            checkRead(model, options);
            if (globalThis.__audioWebFixture.rejectVoice === 'result') {
              throw new ValidationError({ status: 422, message: 'Unprocessable Entity', body: { detail:
                ['voice', 'language_code', 'text'].map(field => ({ type: 'content_policy_violation',
                  categories: ['violence'], loc: ['body', field], msg: 'PRIVATE', input: 'PRIVATE' }))
              } });
            }
            return { requestId: options.requestId, data: { audio: { url: 'https://fixture.example/original.mp3' },
              timestamps: [{ characters: ['H'], character_start_times_seconds: [0], character_end_times_seconds: [0.3] }] } };
          },
        } };
      }`,
    '@/lib/schema': `export async function ensureBillingSchema(){} export async function ensureMediaLibrarySchema(){}`,
    './providers/standalone': `export async function generateSongTrack(input){ const f=globalThis.__audioWebFixture; f.submitted++; if(f.failed) throw new Error('Fixture provider failure'); if(input.lyrics!==f.prepared.normalized.lyrics) throw new Error('Lyrics changed'); return {url:'https://fixture.example/original.mp3',model:'fixture-song',providerKey:'fixture',providerLabel:'Fixture'}; } export const generateAmbienceTrack=()=>{throw new Error('Wrong provider')}; export const generateMinimaxVoiceTrack=generateAmbienceTrack;export {generateElevenVoiceTrack} from ${JSON.stringify(resolve('frontend/src/server/audio/providers/standalone.ts'))};`,
    '@/server/audio/media': `export async function persistOriginalAudio(input){const f=globalThis.__audioWebFixture;f.persistCalls++;if(input.url!=='https://fixture.example/original.mp3')throw new Error('Original changed');if(f.beforePersist)await f.beforePersist(input.jobId);return {audioUrl:'https://fixture.example/stored-original.mp3',durationSec:123.4};} export const mixAudioTracks=()=>{throw new Error('Unexpected transcode')}; export const mixAudioIntoVideo=mixAudioTracks; export const uploadAudioRenderAudio=mixAudioTracks; export const uploadAudioRenderVideo=mixAudioTracks;`,
    '@/server/audio/providers': `export const generateClonedVoiceTrack=()=>{throw new Error('Wrong provider')};export const generateMusicTrack=generateClonedVoiceTrack;export const generateSoundDesignTrack=generateClonedVoiceTrack;export const generateStandardVoiceTrack=generateClonedVoiceTrack;`,
    '@/server/media/detect-has-audio': `export const detectMediaBufferDuration=()=>{throw new Error('Unexpected transcode probe')};`,
    '@/server/media-library': `import {upsertLegacyJobOutputs as persist} from './frontend/server/media-library/job-outputs'; export async function upsertLegacyJobOutputs(row){if(globalThis.__audioWebFixture.outputFailure)throw new Error('https://private.invalid/output?secret=fixture');await persist(row);globalThis.__audioWebFixture.outputCalls++;}`,
    './mcp-output-assets': `export async function promoteCompletedMcpJobOutputs(){return {promoted:0,failed:0,skipped:1};}`,
  };
  await build({ stdin: { resolveDir: process.cwd(), loader: 'ts', contents: `export {generateAudioRun,executeReservedAudioRun} from './frontend/src/server/audio/generate-audio'; export {buildAudioRunReservation} from './frontend/src/server/audio/audio-run-reservation'; export {createInitialAudioJob} from './frontend/src/server/audio/audio-generate-jobs'; export {refundAudioCharge} from './frontend/src/server/audio/audio-generate-receipts'; export {failAudioJob} from './frontend/src/server/audio/audio-generate-jobs'; export {getDb} from '@/lib/db';` },
    outfile: output, bundle: true, platform: 'node', format: 'cjs', packages: 'external', tsconfig: 'frontend/tsconfig.json',
    plugins: [{ name: 'audio-seam-boundaries', setup(builder) {
      builder.onResolve({ filter: /.*/ }, args => args.path in mocks ? { path: args.path, namespace: 'fixture' } : /^(pg|stripe|next\/server)$/.test(args.path) ? { path: requireFrontend.resolve(args.path), external: true } : undefined);
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: mocks[args.path], loader: 'ts', resolveDir: process.cwd() }));
    } }],
  });
  process.env.DATABASE_URL = database.databaseUrl;
  const runtime = requireFrontend(output) as {
    generateAudioRun: typeof import('../frontend/src/server/audio/generate-audio').generateAudioRun;
    executeReservedAudioRun: typeof import('../frontend/src/server/audio/generate-audio').executeReservedAudioRun;
    buildAudioRunReservation: typeof import('../frontend/src/server/audio/audio-run-reservation').buildAudioRunReservation;
    createInitialAudioJob: typeof import('../frontend/src/server/audio/audio-generate-jobs').createInitialAudioJob;
    refundAudioCharge: typeof import('../frontend/src/server/audio/audio-generate-receipts').refundAudioCharge;
    failAudioJob: typeof import('../frontend/src/server/audio/audio-generate-jobs').failAudioJob;
    getDb(): { end(): Promise<void> };
  };
  end = () => runtime.getDb().end();
  const response = await runtime.generateAudioRun({ userId, body: { expectedQuote: { inputKey: prepared.inputKey, totalCents: 45, currency: 'USD', expiresAt: Date.now() + 60_000 } } });
  assert.equal(response.status, 'completed'); assert.equal(response.durationSec, 123.4); assert.equal(response.audioUrl, 'https://fixture.example/stored-original.mp3');
  assert.equal(fixture.submitted, 1); assert.equal(fixture.persistCalls, 1); assert.equal(fixture.outputCalls, 1);
  assert.deepEqual((await database.pool.query("SELECT type,amount_cents FROM app_receipts WHERE job_id=$1", [response.jobId])).rows, [{ type: 'charge', amount_cents: 45 }]);
  const job = (await database.pool.query('SELECT duration_sec,settings_snapshot,status FROM app_jobs WHERE job_id=$1', [response.jobId])).rows[0];
  assert.equal(Number(job.duration_sec), 124); assert.equal(job.settings_snapshot.measuredDurationSec, 123.4); assert.deepEqual(job.settings_snapshot.mediaFacts, { source: 'probe', durationSec: 123.4 }); assert.equal(job.settings_snapshot.lyrics, prepared.normalized.lyrics); assert.equal(job.status, 'completed');
  const audioOutput = (await database.pool.query('SELECT id,duration_sec,mime_type,metadata FROM job_outputs WHERE job_id=$1 AND kind=$2', [response.jobId, 'audio'])).rows[0];
  assert.equal(audioOutput.id, response.jobId + ':audio:0');
  assert.equal(Number(audioOutput.duration_sec), 124);
  assert.equal(audioOutput.metadata.measuredDurationSec, 123.4);
  assert.deepEqual(audioOutput.metadata.mediaFacts, { source: 'probe', durationSec: 123.4 });
  await assert.rejects(runtime.generateAudioRun({ userId, body: { expectedQuote: { inputKey: prepared.inputKey, totalCents: 44, currency: 'USD', expiresAt: Date.now() + 60_000 } } }), /quote changed/);
  assert.equal(fixture.submitted, 1);
  fixture.beforePersist = async jobId => {
    assert.equal(await runtime.failAudioJob(jobId, { progress: 0, message: 'Concurrent terminal failure' }), true);
    await runtime.refundAudioCharge({ userId, jobId });
  };
  await assert.rejects(runtime.generateAudioRun({ userId, body: {} }), /already reached a terminal state/);
  fixture.beforePersist = null;
  assert.equal(fixture.submitted, 2); assert.equal(fixture.persistCalls, 2); assert.equal(fixture.outputCalls, 1);
  const completionLoser = (await database.pool.query(`SELECT status,payment_status,
    (SELECT count(*)::int FROM app_receipts r WHERE r.job_id=j.job_id AND r.type='refund') AS refunds
    FROM app_jobs j WHERE message='Concurrent terminal failure'`)).rows[0];
  assert.deepEqual(completionLoser, { status: 'failed', payment_status: 'refunded_wallet', refunds: 1 });
  fixture.failed = true;
  await assert.rejects(runtime.generateAudioRun({ userId, body: {} }), /Fixture provider failure/);
  assert.equal(fixture.submitted, 3); assert.equal(fixture.persistCalls, 2); assert.equal(fixture.outputCalls, 1);
  assert.deepEqual((await database.pool.query("SELECT type,amount_cents FROM app_receipts WHERE job_id <> $1 AND type IN ('charge','refund') ORDER BY id", [response.jobId])).rows,
    [
      { type: 'charge', amount_cents: 45 }, { type: 'refund', amount_cents: 45 },
      { type: 'charge', amount_cents: 45 }, { type: 'refund', amount_cents: 45 },
    ]);
  await database.pool.query("ALTER TABLE app_receipts ADD CONSTRAINT reject_runner_refund CHECK (type <> 'refund') NOT VALID");
  const originalConsoleError = console.error;
  console.error = () => undefined;
  try {
    await assert.rejects(
      runtime.generateAudioRun({ userId, body: {} }),
      error => error instanceof Error
        && /Fixture provider failure/.test(error.message)
        && /refund reconciliation is pending/i.test(error.message)
    );
  } finally {
    console.error = originalConsoleError;
  }
  const pendingRefund = (await database.pool.query(`SELECT status,payment_status,message,
    (SELECT count(*)::int FROM app_receipts r WHERE r.job_id=j.job_id AND r.type='refund') AS refunds
    FROM app_jobs j WHERE j.job_id <> $1 ORDER BY j.id DESC LIMIT 1`, [response.jobId])).rows[0];
  assert.deepEqual(pendingRefund, {
    status: 'failed',
    payment_status: 'paid_wallet',
    message: 'Fixture provider failure',
    refunds: 0,
  });
  fixture.failed = false;
  fixture.prepared = await prepareAudioRun({ pack: 'voice_only', voiceModel: 'eleven-v4', elevenVoiceId: 'CwhRBWXzGAHq8TQ4Fs17', script: 'a'.repeat(1000) }, userId,
    {env: {FAL_KEY: 'fixture'}, pricingPolicy: {loadOverrides: async () => ({status: 'loaded', rules: [], routingRules: []})}});
  const eleven = await runtime.generateAudioRun({ userId, body: {} });
  assert.equal(eleven.pricing.totalCents, 25);
  assert.equal(eleven.audioUrl, 'https://fixture.example/stored-original.mp3');
  assert.equal(eleven.durationSec, 123.4);
  const settings = (await database.pool.query('SELECT settings_snapshot FROM app_jobs WHERE job_id=$1', [eleven.jobId])).rows[0].settings_snapshot;
  assert.equal(settings.elevenVoiceId, 'CwhRBWXzGAHq8TQ4Fs17');
  assert.equal(settings.providers.tts.model, 'elevenlabs/tts/eleven-v4');
  assert.equal(settings.providers.tts.requestId, fixture.requestId);
  assert.deepEqual(settings.providers.tts.timestamps, [{characters:['H'],character_start_times_seconds:[0],character_end_times_seconds:[0.3]}]);

  await t.test('two pending retries and a completed replay share one paid take and one library asset', async () => {
    const submittedBefore = fixture.submitted;
    const persistedBefore = fixture.persistCalls;
    const release = Promise.withResolvers<void>();
    const reached = Promise.withResolvers<string>();
    fixture.beforePersist = async jobId => {
      fixture.beforePersist = null;
      reached.resolve(jobId);
      await release.promise;
    };
    const body = {
      pack: 'voice_only' as const, voiceModel: 'eleven-v4' as const,
      elevenVoiceId: 'CwhRBWXzGAHq8TQ4Fs17', script: 'a'.repeat(1000), submissionId: randomUUID(),
      expectedQuote: { inputKey: fixture.prepared.inputKey, totalCents: 25, currency: 'USD', expiresAt: Date.now() + 60_000 },
    };
    const first = runtime.generateAudioRun({ userId, body });
    const jobId = await Promise.race([reached.promise, first.then(() => assert.fail('First request skipped persistence'))]);
    try {
      const retries = await Promise.all([runtime.generateAudioRun({ userId, body }), runtime.generateAudioRun({ userId, body })]);
      for (const retry of retries) {
        assert.equal(retry.jobId, jobId);
        assert.equal(retry.status, 'pending');
        assert.equal(retry.audioUrl, null);
        assert.equal(retry.pricing.totalCents, 25);
      }
      await assert.rejects(runtime.generateAudioRun({ userId, body: { ...body, script: 'Change of script' } }),
        { code: 'audio_submission_conflict' });
    } finally { release.resolve(); await first; }
    const replay = await runtime.generateAudioRun({ userId, body });
    assert.equal(replay.status, 'completed');
    assert.equal(replay.jobId, jobId);
    assert.equal(replay.audioUrl, 'https://fixture.example/stored-original.mp3');
    assert.equal(replay.durationSec, 123.4);
    assert.equal(fixture.submitted - submittedBefore, 1);
    assert.equal(fixture.persistCalls - persistedBefore, 1);
    assert.deepEqual((await database.pool.query('SELECT type,amount_cents FROM app_receipts WHERE job_id=$1', [jobId])).rows,
      [{ type: 'charge', amount_cents: 25 }]);
    assert.deepEqual((await database.pool.query('SELECT kind,status FROM job_outputs WHERE job_id=$1', [jobId])).rows,
      [{ kind: 'audio', status: 'ready' }]);
  });

  await t.test('durable completion persistence outage preserves an accepted render without refund', async () => {
    await database.pool.query('ALTER TABLE app_receipts DROP CONSTRAINT reject_runner_refund');
    await database.pool.query(`CREATE FUNCTION reject_audio_completion() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.status='completed' THEN RAISE EXCEPTION 'Fixture completion persistence outage'; END IF; RETURN NEW; END $$;
      CREATE TRIGGER reject_audio_completion BEFORE UPDATE ON app_jobs FOR EACH ROW EXECUTE FUNCTION reject_audio_completion()`);
    const reservation = runtime.buildAudioRunReservation(fixture.prepared, userId);
    await runtime.createInitialAudioJob(reservation.initialJob);
    const submittedBefore = fixture.submitted;
    const persistedBefore = fixture.persistCalls;
    await assert.rejects(runtime.executeReservedAudioRun(reservation.execution, { durableDispatch: true }),
      (error: unknown) => (error as { code?: string }).code === 'audio_completion_reconciliation_pending');
    assert.equal(fixture.submitted - submittedBefore, 1);
    assert.equal(fixture.persistCalls - persistedBefore, 1);
    const uncertain = (await database.pool.query(`SELECT status,payment_status,
      (SELECT count(*)::int FROM app_receipts r WHERE r.job_id=j.job_id AND r.type='refund') refunds
      FROM app_jobs j WHERE job_id=$1`, [reservation.execution.jobId])).rows[0];
    assert.deepEqual(uncertain, { status: 'running', payment_status: 'paid_wallet', refunds: 0 });
    await database.pool.query('DROP TRIGGER reject_audio_completion ON app_jobs');
  });

  await t.test('durable output projection errors keep private URLs out of application logs', async () => {
    const reservation = runtime.buildAudioRunReservation(fixture.prepared, userId);
    await runtime.createInitialAudioJob(reservation.initialJob);
    fixture.outputFailure = true;
    const warnings: unknown[] = [];
    const originalWarn = console.warn;
    console.warn = (...args) => { warnings.push(args); };
    try {
      const result = await runtime.executeReservedAudioRun(reservation.execution, { durableDispatch: true });
      assert.equal(result.status, 'completed');
      assert.equal(warnings.length, 1);
      assert.doesNotMatch(JSON.stringify(warnings), /private\.invalid|secret=fixture/);
      assert.doesNotMatch(warnings.map(String).join(' '), /private\.invalid|secret=fixture/);
    } finally { console.warn = originalWarn; fixture.outputFailure = false; }
    assert.equal((await database.pool.query("SELECT count(*)::int n FROM app_receipts WHERE job_id=$1 AND type='refund'", [reservation.execution.jobId])).rows[0].n, 0);
  });

  for (const stage of ['submit', 'result'] as const) {
    await t.test('voice rejection at ' + stage + ' and its web replay share one exact refund', async t => {
      const before = fixture.submitted;
      const body = {
        pack: 'voice_only' as const, voiceModel: 'eleven-v4' as const,
        elevenVoiceId: 'CwhRBWXzGAHq8TQ4Fs17', script: 'a'.repeat(1000), submissionId: randomUUID(),
        expectedQuote: { inputKey: fixture.prepared.inputKey, totalCents: 25, currency: 'USD', expiresAt: Date.now() + 60_000 },
      };
      const logs = t.mock.method(console, 'warn', () => undefined);
      fixture.rejectVoice = stage;
      const rejected = await runtime.generateAudioRun({ userId, body });
      fixture.rejectVoice = null;
      assert.equal(rejected.status, 'failed');
      assert.equal(rejected.failureCode, stage === 'result' ? 'voice_violence_flagged' : 'voice_request_rejected');
      const diagnostic = logs.mock.calls[0].arguments[1];
      assert.equal(diagnostic.stage, stage);
      assert.equal(diagnostic.requestId, stage === 'result' ? fixture.requestId : undefined);
      assert.equal(diagnostic.status, 422);
      assert.doesNotMatch(JSON.stringify(diagnostic), /PRIVATE/);
      assert.ok(!JSON.stringify(rejected).includes(fixture.requestId));
      assert.equal(rejected.paymentStatus, 'refunded_wallet');
      assert.doesNotMatch(JSON.stringify(rejected), /PRIVATE/);
      assert.deepEqual(await runtime.generateAudioRun({ userId, body }), rejected);
      assert.equal(fixture.submitted, before + 1);
      const receipts = await database.pool.query('SELECT type,amount_cents FROM app_receipts WHERE job_id=$1 ORDER BY type', [rejected.jobId]);
      assert.deepEqual(receipts.rows, [{ type: 'charge', amount_cents: 25 }, { type: 'refund', amount_cents: 25 }]);
    });
  }
});
