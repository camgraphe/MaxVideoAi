import { insertAudioEnginePrice } from './helpers/audio-price-fixture';
import { getFalClient } from '../frontend/src/lib/fal-client';
import { ValidationError } from '@fal-ai/client';
import { readOwnedVoiceSettings } from '../frontend/src/server/agent-api/audio-voice-reuse';
import { acceptReferenceRights } from '../frontend/server/reference-rights';
import assert from 'node:assert/strict';
import test from 'node:test';

import { getDb, withDbTransaction, type QueryExecutor } from '../frontend/src/lib/db';
import { loadPricingPolicyOverridesWithExecutor } from '../frontend/src/lib/pricing-rule-store';
import { prepareAudioRun } from '../frontend/src/server/audio/prepare-audio';
import { completeAudioJob, createInitialAudioJobInExecutor, failAudioJob } from '../frontend/src/server/audio/audio-generate-jobs';
import { refundAudioCharge } from '../frontend/src/server/audio/audio-generate-receipts';
import { listAudioCapabilities, listMcpAudioCapabilities } from '../frontend/src/server/agent-api/audio-capabilities';
import { createPrepareAudioGenerationService } from '../frontend/src/server/agent-api/prepare-audio-generation';
import { createConfirmAudioGenerationService } from '../frontend/src/server/agent-api/confirm-audio-generation';
import { createMcpAudioExecutionDependencies } from '../frontend/src/server/agent-api/audio-execution';
import { resolveOwnedAudioReference } from '../frontend/src/server/agent-api/audio-reference-assets';
import { hashCanonicalGenerationRequest } from '../frontend/src/server/agent-api/generation-normalization';
import * as videoQuotes from '../frontend/src/server/agent-api/quote-repository';
import type { AgentPrincipal } from '../frontend/src/server/agent-api/principal';
import { createPaidGenerationTestSchema, missingDisposablePostgresCommand, startDisposablePostgres } from './helpers/disposable-postgres';

const capabilities = () => listAudioCapabilities({ FAL_KEY: 'fixture-provider-configuration' });
const sfxRequest = {
  schemaVersion: 1 as const, surface: 'audio' as const,
  engineId: 'audio-sfx-only', mode: 'sfx_only' as const,
  prompt: 'A wooden door closes in a quiet room', settings: { durationSec: 8 },
  references: [], outputCount: 1 as const,
};

function identity(suffix: string): AgentPrincipal {
  return {
    userId: `00000000-0000-4000-8000-${suffix.padStart(12, '0')}`,
    clientId: `audio-client-${suffix}`,
    emailVerified: true,
    authMethod: 'oauth',
  };
}

test('Audio prepare/confirm services preserve exact quote and reservation semantics in PostgreSQL', { timeout: 90_000 }, async t => {
  const missing = missingDisposablePostgresCommand();
  if (missing) return t.skip(`${missing} is unavailable`);
  const pg = await startDisposablePostgres('mcp-audio-services');
  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = pg.databaseUrl;
  t.after(async () => {
    await getDb().end();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    await pg.cleanup();
  });
  await createPaidGenerationTestSchema(pg.pool);
  await pg.pool.query(`
    CREATE TABLE profiles(id uuid PRIMARY KEY, preferred_currency text);
    CREATE TABLE job_outputs (
      id text PRIMARY KEY, job_id text NOT NULL, user_id text, kind text NOT NULL,
      url text NOT NULL, storage_url text, mime_type text, width integer, height integer,
      duration_sec integer, status text NOT NULL DEFAULT 'ready', metadata jsonb
    );
    CREATE TABLE media_assets (
      id text PRIMARY KEY, public_id text UNIQUE NOT NULL, user_id text, kind text NOT NULL,
      url text NOT NULL, mime_type text, width integer, height integer, size_bytes bigint,
      source_job_id text, status text NOT NULL DEFAULT 'ready', metadata jsonb,
      deleted_at timestamptz
    );
  `);
  const executor: QueryExecutor = {
    query: async (sql, params) => (await pg.pool.query(sql, params as unknown[])).rows,
  };
  const pricingPolicy = {
    loadOverrides: () => loadPricingPolicyOverridesWithExecutor(executor),
  };
  const prepare = createPrepareAudioGenerationService('https://maxvideoai.com', {
    paidGenerationEnabled: () => true,
    listCapabilities: capabilities,
    prepareRun: (body, userId) => prepareAudioRun(body, userId, {
      env: { FAL_KEY: 'fixture-provider-configuration' }, pricingPolicy,
    }),
  });
  const seedWallet = async (principal: AgentPrincipal, cents: number) => {
    await pg.pool.query("INSERT INTO profiles VALUES ($1,'usd')", [principal.userId]);
    await pg.pool.query("INSERT INTO app_receipts(user_id,type,amount_cents,currency) VALUES ($1,'topup',$2,'USD')", [principal.userId, cents]);
  };
  const successfulConfirm = (onExecute: (jobId: string) => void = () => undefined) =>
    createConfirmAudioGenerationService('https://maxvideoai.com', {
      paidGenerationEnabled: () => true,
      listCapabilities: capabilities,
      executeRun: async run => {
        onExecute(run.jobId);
        const won = await completeAudioJob(run.jobId, {
          progress: 100, message: 'Audio render complete.', audioUrl: 'https://media.maxvideoai.com/audio/result.mp3',
        });
        assert.equal(won, true);
        return { ok: true };
      },
    });

  await t.test('ToolAssetRef resolution keeps exact owner, output identity, original URL and stored facts', async () => {
    const principal = identity('80');
    await seedWallet(principal, 1000);
    await pg.pool.query(`INSERT INTO app_jobs(job_id,user_id,surface,status,hidden)
      VALUES ('source-video-job',$1,'video','completed',false)`, [principal.userId]);
    await pg.pool.query(`INSERT INTO job_outputs
      (id,job_id,user_id,kind,url,storage_url,mime_type,width,height,duration_sec,status,metadata)
      VALUES ('source-video-output','source-video-job',$1,'video','https://media.maxvideoai.com/preview.mp4',
        'https://media.maxvideoai.com/original.mp4','video/mp4',1920,1080,9,'ready',$2::jsonb)`,
    [principal.userId, JSON.stringify({ durationSec: 9.125 })]);
    const resolved = await resolveOwnedAudioReference(principal, {
      role: 'source_video',
      asset: { type: 'job-output', jobId: 'source-video-job', outputId: 'source-video-output', kind: 'video' },
    });
    assert.equal(resolved.originalUrl, 'https://media.maxvideoai.com/original.mp4');
    assert.equal(resolved.durationSec, 9.125);
    assert.equal(resolved.width, 1920);
    await assert.rejects(resolveOwnedAudioReference({ ...principal, userId: identity('79').userId }, {
      role: 'source_video',
      asset: { type: 'job-output', jobId: 'source-video-job', outputId: 'source-video-output', kind: 'video' },
    }), (error: unknown) => (error as { code?: string }).code === 'REFERENCE_NOT_FOUND');
  });

  await t.test('the public MCP catalog bounds preparation and confirmation before references, quotes and charges', async t => {
    await pg.pool.query("UPDATE app_pricing_rules SET margin_percent=2 WHERE id='default'");
    t.after(() => pg.pool.query("UPDATE app_pricing_rules SET margin_percent=.2 WHERE id='default'"));
    const principal = identity('95');
    await seedWallet(principal, 1000);
    const narration = { surface: 'audio' as const, engineId: 'audio-voice-only', mode: 'voice_only' as const,
      prompt: '', settings: { script: 'a'.repeat(1000) } };
    let referenceReads = 0;
    let preparedRuns = 0;
    let executions = 0;
    const publicCatalog = () => listMcpAudioCapabilities({ FAL_KEY: 'fixture-provider-configuration' });
    const publicPrepare = createPrepareAudioGenerationService('https://maxvideoai.com', {
      paidGenerationEnabled: () => true, listCapabilities: publicCatalog,
      resolveReference: async () => { referenceReads++; throw new Error('Excluded reference must not resolve'); },
      prepareRun: (body, userId) => { preparedRuns++; return prepareAudioRun(body, userId, {
        env: { FAL_KEY: 'fixture-provider-configuration' }, pricingPolicy,
      }); },
    });
    for (const excluded of [sfxRequest,
      { ...narration, settings: { ...narration.settings, voiceModel: 'seed' as const } },
      { ...narration, settings: { ...narration.settings, voiceModel: 'minimax' as const } },
      { ...narration, references: [{ role: 'voice_sample' as const,
        asset: { type: 'asset' as const, assetId: 'unread-sample', kind: 'audio' as const } }] },
    ]) {
      await assert.rejects(publicPrepare(excluded, principal), (error: unknown) => (error as { code?: string }).code === 'ENGINE_UNAVAILABLE');
    }
    assert.equal(referenceReads, 0);
    assert.equal(preparedRuns, 0);
    const quote = await publicPrepare(narration, principal);
    assert.equal(quote.summary.settings.voiceModel, 'eleven-v4');
    assert.equal(quote.price.amountCents, 25);
    const publicConfirm = createConfirmAudioGenerationService('https://maxvideoai.com', {
      paidGenerationEnabled: () => true, listCapabilities: publicCatalog,
      executeRun: async run => { executions++; await completeAudioJob(run.jobId, {
        progress: 100, message: 'Complete', audioUrl: 'https://media.maxvideoai.com/audio/result.mp3',
      }); },
    });
    await assert.rejects(prepare({ ...narration, settings: { voiceModel:'seed', script:'x'.repeat(2048) } }, principal),
      { code:'PARAMETER_INVALID', message:/2,048.*scriptGuide.*same speaker/, nextAction:{ type:'revise_request', field:'settings.script' } });
    const legacyQuote = await prepare({ ...narration, settings: { ...narration.settings, voiceModel: 'seed' } }, principal);
    await assert.rejects(publicConfirm({ quoteId: legacyQuote.quoteId, confirmed: true }, principal),
      (error: unknown) => (error as { code?: string }).code === 'QUOTE_EXPIRED');
    const confirmed = await publicConfirm({ quoteId: quote.quoteId, confirmed: true }, principal);
    assert.equal(confirmed.status, 'completed');
    assert.equal(executions, 1);
    assert.equal((await pg.pool.query("SELECT count(*)::int n FROM app_receipts WHERE user_id=$1 AND type='charge'", [principal.userId])).rows[0].n, 1);
  });

  await t.test('a soundtrack quote flags likely trimming before approval and preserves the full spoken line', async t => {
    const principal = identity('202');
    await seedWallet(principal, 1000);
    await acceptReferenceRights(principal.userId, 'en');
    const assetId = 'ma_22222222222222222222222222222222';
    await pg.pool.query(`INSERT INTO media_assets
      (id,public_id,user_id,kind,url,mime_type,size_bytes,status,metadata)
      VALUES ('timing-video',$1,$2,'video','https://media.maxvideoai.com/timing.mp4','video/mp4',2048,'ready','{}')`,
    [assetId, principal.userId]);
    await insertAudioEnginePrice(pg);
    t.after(() => pg.pool.query("DELETE FROM app_pricing_rules WHERE id='admin-audio-generation'"));
    const env = { FAL_KEY: 'offline', MCP_AUDIO_EXTENDED_ENABLED: 'true', MCP_AUDIO_EXECUTION_MODE: 'site' };
    const quote = createPrepareAudioGenerationService('https://maxvideoai.com', {
      paidGenerationEnabled: () => true, listCapabilities: () => listMcpAudioCapabilities(env),
      prepareRun: (body, userId) => prepareAudioRun(body, userId, {
        env, pricingPolicy, inspectSourceVideo: async () => ({ durationSec: 8, width: 1280, height: 720 }),
      }),
    });
    const request = (script: string) => quote({
      surface: 'audio', engineId: 'audio-cinematic-voice', mode: 'cinematic_voice', prompt: '',
      settings: { voiceModel: 'seed', mood: 'dreamy', musicEnabled: false, script },
      references: [{ role: 'source_video', asset: { type: 'asset', kind: 'video', assetId } }],
    }, principal);
    const line = 'Stay '.repeat(150).trim();
    const long = await request(line);
    assert.match(long.narrationWarning ?? '', /60 s.*8 s.*full script/);
    assert.equal(long.summary.settings.script, line);
    assert.equal(long.price.amountCents, 95);
    assert.equal(long.confirmationRequired, true);
    const short = await request('Stay.');
    assert.equal(short.narrationWarning, undefined);
    assert.equal(short.price.amountCents, 40);
    assert.notEqual(short.quoteId, long.quoteId);
    assert.equal((await pg.pool.query("SELECT 1 FROM app_receipts WHERE user_id=$1 AND type='charge'", [principal.userId])).rowCount, 0);
  });

  await t.test('moving SFX from the global ×1.30 to Audio ×3 requires fresh approval and a single charge', async t => {
    const principal = identity('201');
    await seedWallet(principal, 1000);
    const env = { FAL_KEY: 'offline', MCP_AUDIO_EXTENDED_ENABLED: 'true', MCP_AUDIO_EXECUTION_MODE: 'site' };
    const catalog = () => listMcpAudioCapabilities(env);
    const sitePrepare = createPrepareAudioGenerationService('https://maxvideoai.com', {
      paidGenerationEnabled: () => true, listCapabilities: catalog,
      prepareRun: (body, userId) => prepareAudioRun(body, userId, { env, pricingPolicy }),
    });
    let executions = 0;
    const siteConfirm = createConfirmAudioGenerationService('https://maxvideoai.com', {
      ...createMcpAudioExecutionDependencies(env),
      paidGenerationEnabled: () => true, listCapabilities: catalog,
      executeRun: async run => {
        executions++;
        await completeAudioJob(run.jobId, { progress: 100, message: 'Complete', audioUrl: 'https://media.maxvideoai.com/audio/result.mp3' });
      },
    });
    const request = { ...sfxRequest, settings: { ...sfxRequest.settings, soundModel: 'stable-audio-3' as const } };
    t.after(() => pg.pool.query(`DELETE FROM app_pricing_rules WHERE id='admin-audio-generation';
      UPDATE app_pricing_rules SET margin_percent=.2 WHERE id='default'`));
    await pg.pool.query("UPDATE app_pricing_rules SET margin_percent=.3 WHERE id='default'");
    const old = await sitePrepare(request, principal);
    assert.equal(old.price.amountCents, 5);
    await insertAudioEnginePrice(pg);
    await assert.rejects(siteConfirm({ quoteId: old.quoteId, confirmed: true }, principal), { code: 'QUOTE_EXPIRED' });
    const charges = async () => (await pg.pool.query("SELECT amount_cents FROM app_receipts WHERE user_id=$1 AND type='charge'", [principal.userId])).rows;
    assert.equal(executions, 0);
    assert.deepEqual(await charges(), []);
    const fresh = await sitePrepare(request, principal);
    assert.equal(fresh.price.amountCents, 15);
    assert.equal((await prepare(request, principal)).price.amountCents, 15);
    assert.deepEqual(await charges(), []);
    const confirmed = await siteConfirm({ quoteId: fresh.quoteId, confirmed: true }, principal);
    const replay = await siteConfirm({ quoteId: fresh.quoteId, confirmed: true }, principal);
    assert.equal(confirmed.status, 'completed');
    assert.equal(replay.jobId, confirmed.jobId);
    assert.equal(executions, 1);
    assert.deepEqual(await charges(), [{ amount_cents: 15 }]);
  });

  await t.test('site mode uses native price without dispatch schema, rejects a mode switch, and replays one paid job', async () => {
    const principal = identity('199');
    await seedWallet(principal, 1000);
    const env = { FAL_KEY: 'fixture-provider-configuration', MCP_AUDIO_EXTENDED_ENABLED: 'true', MCP_AUDIO_EXECUTION_MODE: 'site' };
    const siteCatalog = () => listMcpAudioCapabilities(env);
    const sitePrepare = createPrepareAudioGenerationService('https://maxvideoai.com', {
      paidGenerationEnabled: () => true, listCapabilities: siteCatalog,
      prepareRun: (body, userId) => prepareAudioRun(body, userId, { env, pricingPolicy }),
    });
    const quote = await sitePrepare(sfxRequest, principal);
    const nativeQuote = await prepare(sfxRequest, principal);
    assert.equal(quote.price.amountCents, 5);
    assert.equal(quote.price.amountCents, nativeQuote.price.amountCents);
    let executions = 0;
    const siteConfirm = createConfirmAudioGenerationService('https://maxvideoai.com', {
      ...createMcpAudioExecutionDependencies(env),
      paidGenerationEnabled: () => true, listCapabilities: siteCatalog,
      executeRun: async run => {
        executions++;
        assert.equal(run.userId, principal.userId);
        await completeAudioJob(run.jobId, { progress: 100, message: 'Complete', audioUrl: 'https://media.maxvideoai.com/audio/result.mp3' });
      },
    });
    const workerEnv = { ...env, MCP_AUDIO_EXECUTION_MODE: 'worker', AUDIO_GENERATION_WORKER_ENABLED: 'true' };
    const workerConfirm = createConfirmAudioGenerationService('https://maxvideoai.com', {
      ...createMcpAudioExecutionDependencies(workerEnv),
      paidGenerationEnabled: () => true, listCapabilities: () => listMcpAudioCapabilities(workerEnv),
    });
    await assert.rejects(workerConfirm({ quoteId: quote.quoteId, confirmed: true }, principal),
      (error: unknown) => (error as { code?: string }).code === 'QUOTE_EXPIRED');
    assert.equal((await pg.pool.query("SELECT count(*)::int n FROM app_receipts WHERE user_id=$1 AND type='charge'", [principal.userId])).rows[0].n, 0);
    const first = await siteConfirm({ quoteId: quote.quoteId, confirmed: true }, principal);
    const replay = await siteConfirm({ quoteId: quote.quoteId, confirmed: true }, principal);
    assert.equal(first.status, 'completed');
    assert.equal(replay.jobId, first.jobId);
    assert.equal(executions, 1);
    assert.equal((await pg.pool.query('SELECT count(*)::int n FROM app_jobs WHERE user_id=$1', [principal.userId])).rows[0].n, 1);
    const charges = (await pg.pool.query("SELECT amount_cents FROM app_receipts WHERE user_id=$1 AND type='charge'", [principal.userId])).rows;
    assert.deepEqual(charges, [{ amount_cents: 5 }]);
    assert.equal((await pg.pool.query("SELECT to_regclass('audio_generation_dispatch') present")).rows[0].present, null);
  });

  await t.test('prepare writes only its exact expiring quote and exposes top-up facts', async () => {
    const principal = identity('81');
    await seedWallet(principal, 70);
    const result = await prepare(sfxRequest, principal);
    assert.equal(result.price.amountCents, 5);
    assert.deepEqual(result.balance, { beforeCents: 70, afterCents: 65 });
    assert.equal(result.topupRequired, false);
    assert.equal(result.confirmationRequired, true);
    assert.equal((await pg.pool.query('SELECT count(*)::int AS n FROM app_jobs WHERE user_id=$1', [principal.userId])).rows[0].n, 0);
    assert.equal((await pg.pool.query("SELECT count(*)::int AS n FROM app_receipts WHERE user_id=$1 AND type='charge'", [principal.userId])).rows[0].n, 0);
    const stored = (await pg.pool.query('SELECT state,price_cents,currency,request_json,pricing_snapshot FROM mcp_generation_quotes WHERE quote_id=$1', [result.quoteId])).rows[0];
    assert.equal(stored.state, 'prepared');
    assert.equal(stored.price_cents, 5);
    assert.equal(stored.request_json.surface, 'audio');
    assert.equal(stored.pricing_snapshot.mcpAudio.requestHash, result.requestHash);
  });

  await t.test('same-quote concurrent confirmation creates one job/debit/provider attempt and replays the status', async () => {
    const principal = identity('82');
    await seedWallet(principal, 1000);
    const quote = await prepare(sfxRequest, principal);
    let executions = 0;
    const confirm = successfulConfirm(() => { executions += 1; });
    const [first, second] = await Promise.all([
      confirm({ quoteId: quote.quoteId, confirmed: true }, principal),
      confirm({ quoteId: quote.quoteId, confirmed: true }, principal),
    ]);
    const replay = await confirm({ quoteId: quote.quoteId, confirmed: true }, principal);
    assert.equal(first.jobId, second.jobId);
    assert.equal(first.jobId, replay.jobId);
    assert.equal(executions, 1);
    assert.equal((await pg.pool.query("SELECT count(*)::int AS n FROM app_receipts WHERE user_id=$1 AND type='charge'", [principal.userId])).rows[0].n, 1);
    assert.equal((await pg.pool.query('SELECT count(*)::int AS n FROM app_jobs WHERE user_id=$1', [principal.userId])).rows[0].n, 1);
    assert.equal((await pg.pool.query('SELECT state FROM mcp_generation_quotes WHERE quote_id=$1', [quote.quoteId])).rows[0].state, 'accepted');
  });

  await t.test('Eleven v4 exact voice and settings survive a quote and concurrent OAuth confirmation', async () => {
    const principal = identity('94');
    await seedWallet(principal, 1000);
    const quote = await prepare({ schemaVersion: 1, surface: 'audio', engineId: 'audio-voice-only', mode: 'voice_only',
      prompt: '', settings: { voiceModel: 'eleven-v4', script: 'a'.repeat(1000), elevenVoiceId: 'CwhRBWXzGAHq8TQ4Fs17', elevenStability: 0, elevenSimilarityBoost: 0.8 },
      references: [], outputCount: 1 }, principal);
    const stored = (await pg.pool.query('SELECT request_json FROM mcp_generation_quotes WHERE quote_id=$1', [quote.quoteId])).rows[0];
    assert.equal(stored.request_json.settings.elevenVoiceId, 'CwhRBWXzGAHq8TQ4Fs17');
    assert.equal(stored.request_json.settings.elevenStability, 0);
    let executions = 0;
    const confirm = successfulConfirm(() => { executions++; });
    const results = await Promise.all([confirm({quoteId: quote.quoteId, confirmed: true}, principal), confirm({quoteId: quote.quoteId, confirmed: true}, principal)]);
    assert.equal(results[0].jobId, results[1].jobId);
    assert.equal(executions, 1);
    assert.equal((await pg.pool.query("SELECT count(*)::int AS n FROM app_receipts WHERE job_id=$1 AND type='charge'", [results[0].jobId])).rows[0].n, 1);
  });

  await t.test('new line from one owned sample includes Qwen encoding, one debit, recovery and no script or URL leakage', async () => {
    const principal = identity('171');
    await seedWallet(principal, 1000);
    await acceptReferenceRights(principal.userId, 'en');
    const assetId = 'ma_' + 'e'.repeat(32);
    await pg.pool.query(`INSERT INTO media_assets(id,public_id,user_id,kind,url,mime_type,size_bytes)
      VALUES ('reuse-voice',$1,$2,'audio','https://media.maxvideoai.com/reuse.wav','audio/wav',2048)`, [assetId, principal.userId]);
    const quoteVoice = createPrepareAudioGenerationService('https://maxvideoai.com', {
      paidGenerationEnabled: () => true, listCapabilities: capabilities,
      prepareRun: (body, userId) => prepareAudioRun(body, userId, { pricingPolicy, inspectVoiceSample: async () => 10 }),
    });
    const input = { surface: 'audio' as const, engineId: 'audio-voice-only', mode: 'voice_only' as const, prompt: '',
      settings: { script: 'Now turn the wheel.', language: 'english' as const },
      references: [{ role: 'voice_sample' as const, asset: { type: 'asset' as const, assetId, kind: 'audio' as const } }] };
    const guided = await quoteVoice(input, principal);
    assert.equal(guided.summary.settings.voiceModel, 'seed-1.5');
    const quote = await quoteVoice({ ...input, settings: { ...input.settings, voiceModel: 'qwen3-1.7b' } }, principal);
    assert.notEqual(quote.requestHash, guided.requestHash);
    const stored = (await pg.pool.query('SELECT pricing_snapshot FROM mcp_generation_quotes WHERE quote_id=$1',[quote.quoteId])).rows[0].pricing_snapshot;
    assert.equal(stored.mcpAudio.voiceSampleSeconds, 10);
    assert.deepEqual(stored.meta.vendorCostComponents.map((c: {model:string}) => c.model),
      ['fal-ai/qwen-3-tts/clone-voice/1.7b','fal-ai/qwen-3-tts/text-to-speech/1.7b']);
    let calls = 0;
    const confirm = successfulConfirm(() => calls++);
    const first = await confirm({quoteId:quote.quoteId,confirmed:true},principal);
    const replay = await confirm({quoteId:quote.quoteId,confirmed:true},principal);
    assert.equal(first.jobId,replay.jobId);
    assert.equal(calls,1);
    const charges = await pg.pool.query("SELECT amount_cents FROM app_receipts WHERE user_id=$1 AND type='charge'",[principal.userId]);
    assert.deepEqual(charges.rows,[{amount_cents:stored.totalCents}]);
    const saved = await readOwnedVoiceSettings(principal, first.jobId, executor);
    assert.deepEqual(saved.references,input.references);
    assert.deepEqual(saved.settings,{voiceModel:'qwen3-1.7b',language:'english'});
    assert.doesNotMatch(JSON.stringify(saved),/https|wheel/);
    await assert.rejects(readOwnedVoiceSettings(identity('172'),first.jobId,executor),{code:'REFERENCE_NOT_FOUND'});
    await pg.pool.query('UPDATE media_assets SET deleted_at=now() WHERE public_id=$1',[assetId]);
    await assert.rejects(readOwnedVoiceSettings(principal,first.jobId,executor),{code:'REFERENCE_INVALID'});
    await pg.pool.query(`INSERT INTO app_jobs(job_id,user_id,surface,status,hidden)
      VALUES ('original-speech',$1,'audio','completed',false)`, [principal.userId]);
    await pg.pool.query(`INSERT INTO job_outputs(id,job_id,user_id,kind,url)
      VALUES ('original-take','original-speech',$1,'audio','https://media.maxvideoai.com/take.wav')`,[principal.userId]);
    await pg.pool.query(`UPDATE app_jobs SET settings_snapshot=jsonb_set(settings_snapshot::jsonb,'{refs,voiceSampleUrl}',
      '"https://media.maxvideoai.com/take.wav"') WHERE job_id=$1`,[first.jobId]);
    assert.deepEqual((await readOwnedVoiceSettings(principal,first.jobId,executor)).references,
      [{role:'voice_sample',asset:{kind:'audio',type:'job-output',jobId:'original-speech',outputId:'original-take'}}]);
  });

  await t.test('distinct quotes serialize a wallet that can fund only one attempt', async () => {
    const principal = identity('83');
    await seedWallet(principal, 7);
    const quotes = await Promise.all([prepare(sfxRequest, principal), prepare(sfxRequest, principal)]);
    let executions = 0;
    const confirm = successfulConfirm(() => { executions += 1; });
    const results = await Promise.allSettled(quotes.map(quote =>
      confirm({ quoteId: quote.quoteId, confirmed: true }, principal)));
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(results.filter(result => result.status === 'rejected').length, 1);
    const rejection = (results.find(result => result.status === 'rejected') as PromiseRejectedResult).reason;
    assert.equal(rejection.code, 'INSUFFICIENT_FUNDS');
    assert.equal(executions, 1);
    const ledger = await pg.pool.query(`SELECT
      count(*) FILTER (WHERE type='charge')::int AS charges,
      SUM(CASE WHEN type='topup' THEN amount_cents WHEN type='refund' THEN amount_cents WHEN type='charge' THEN -amount_cents ELSE 0 END)::int AS balance
      FROM app_receipts WHERE user_id=$1`, [principal.userId]);
    assert.deepEqual(ledger.rows[0], { charges: 1, balance: 2 });
    assert.equal((await pg.pool.query("SELECT count(*)::int AS n FROM mcp_generation_quotes WHERE user_id=$1 AND state='prepared'", [principal.userId])).rows[0].n, 1);
  });

  await t.test('job/debit/claim rollback together when reservation persistence aborts', async () => {
    const principal = identity('84');
    await seedWallet(principal, 1000);
    const quote = await prepare(sfxRequest, principal);
    const confirm = createConfirmAudioGenerationService('https://maxvideoai.com', {
      paidGenerationEnabled: () => true,
      listCapabilities: capabilities,
      reserveInitialJob: async (initialJob, { executor: tx }) => {
        await createInitialAudioJobInExecutor(tx, initialJob);
        throw new Error('forced reservation rollback');
      },
      executeRun: async () => assert.fail('rolled-back reservation cannot execute'),
    });
    await assert.rejects(confirm({ quoteId: quote.quoteId, confirmed: true }, principal), /forced reservation rollback/);
    assert.equal((await pg.pool.query('SELECT state FROM mcp_generation_quotes WHERE quote_id=$1', [quote.quoteId])).rows[0].state, 'prepared');
    assert.equal((await pg.pool.query("SELECT count(*)::int AS n FROM app_receipts WHERE user_id=$1 AND type='charge'", [principal.userId])).rows[0].n, 0);
    assert.equal((await pg.pool.query('SELECT count(*)::int AS n FROM app_jobs WHERE user_id=$1', [principal.userId])).rows[0].n, 0);
  });

  await t.test('a confirmed voice rejection stays actionable on replay with one execution', async t => {
    const principal = identity('296');
    await seedWallet(principal, 1000);
    const quote = await prepare({ surface: 'audio', engineId: 'audio-voice-only', mode: 'voice_only',
      prompt: '', settings: { script: 'A new line.' } }, principal);
    const requestId = 'c712cc3c-301b-4ab1-966c-f7a45170871f';
    const post = t.mock.method(globalThis, 'fetch', async () => Response.json({ request_id: requestId }, { status: 202 }));
    const { queue } = getFalClient();
    t.mock.method(queue, 'subscribeToStatus', async () => ({ status: 'COMPLETED', request_id: requestId }));
    const result = t.mock.method(queue, 'result', async () => {
      throw new ValidationError({ status: 422, message: 'Unprocessable Entity', body: { detail:
        ['voice', 'language_code', 'text'].map(field => ({ type: 'content_policy_violation',
          categories: ['violence'], loc: ['body', field], msg: 'PRIVATE', input: 'PRIVATE' }))
      } });
    });
    const confirm = createConfirmAudioGenerationService('https://maxvideoai.com', {
      paidGenerationEnabled: () => true, listCapabilities: capabilities,
      ...createMcpAudioExecutionDependencies({ MCP_AUDIO_EXTENDED_ENABLED: 'true', MCP_AUDIO_EXECUTION_MODE: 'site' }),
    });
    const first = await confirm({ quoteId: quote.quoteId, confirmed: true }, principal);
    assert.deepEqual(await confirm({ quoteId: quote.quoteId, confirmed: true }, principal), first);
    assert.equal(post.mock.callCount(), 1);
    assert.equal(result.mock.callCount(), 1);
    assert.equal(first.status, 'failed');
    assert.equal(first.paymentStatus, 'refunded_wallet');
    assert.equal(first.retryAfterSeconds, null);
    assert.match(first.message!, /violence category.*returned to your wallet.*explicit user approval/);
    assert.doesNotMatch(JSON.stringify(first), /PRIVATE/);
    const ledger = await pg.pool.query('SELECT type,amount_cents FROM app_receipts WHERE job_id=$1 ORDER BY type', [first.jobId]);
    assert.deepEqual(ledger.rows, [{ type: 'charge', amount_cents: first.priceCents }, { type: 'refund', amount_cents: first.priceCents }]);
  });

  await t.test('provider failure is terminal, exactly refunded, and never retried by confirmation replay', async () => {
    const principal = identity('85');
    await seedWallet(principal, 1000);
    const quote = await prepare(sfxRequest, principal);
    let executions = 0;
    const confirm = createConfirmAudioGenerationService('https://maxvideoai.com', {
      paidGenerationEnabled: () => true,
      listCapabilities: capabilities,
      executeRun: async run => {
        executions += 1;
        assert.equal(await failAudioJob(run.jobId, { progress: 0, message: 'Fixture provider rejected.' }), true);
        await refundAudioCharge({ userId: run.userId, jobId: run.jobId });
        throw new Error('fixture provider failure');
      },
    });
    const failed = await confirm({ quoteId: quote.quoteId, confirmed: true }, principal);
    const replay = await confirm({ quoteId: quote.quoteId, confirmed: true }, principal);
    assert.equal(failed.status, 'failed');
    assert.equal(failed.paymentStatus, 'refunded_wallet');
    assert.doesNotMatch(failed.message ?? '', /Fixture provider/i);
    assert.equal(replay.jobId, failed.jobId);
    assert.equal(executions, 1);
    const ledger = await pg.pool.query("SELECT type,amount_cents FROM app_receipts WHERE user_id=$1 AND type IN ('charge','refund') ORDER BY type", [principal.userId]);
    assert.deepEqual(ledger.rows, [{ type: 'charge', amount_cents: 5 }, { type: 'refund', amount_cents: 5 }]);
    assert.equal((await pg.pool.query('SELECT state FROM mcp_generation_quotes WHERE quote_id=$1', [quote.quoteId])).rows[0].state, 'failed');
  });

  await t.test('expiry, catalogue/price drift, reference removal, ownership and cumulative mixed limits reject before debit', async () => {
    const expiredPrincipal = identity('86');
    await seedWallet(expiredPrincipal, 1000);
    const prepareExpired = createPrepareAudioGenerationService('https://maxvideoai.com', {
      paidGenerationEnabled: () => true,
      listCapabilities: capabilities,
      prepareRun: (body, userId) => prepareAudioRun(body, userId, {
        env: { FAL_KEY: 'fixture-provider-configuration' }, pricingPolicy,
      }),
      now: () => new Date(Date.now() - 46 * 60_000),
    });
    const expired = await prepareExpired(sfxRequest, expiredPrincipal);
    const confirm = successfulConfirm();
    await assert.rejects(confirm({ quoteId: expired.quoteId, confirmed: true }, expiredPrincipal), (error: unknown) => (error as { code?: string }).code === 'QUOTE_EXPIRED');
    assert.equal((await pg.pool.query('SELECT state FROM mcp_generation_quotes WHERE quote_id=$1', [expired.quoteId])).rows[0].state, 'expired');

    const driftPrincipal = identity('87');
    await seedWallet(driftPrincipal, 1000);
    const drift = await prepare(sfxRequest, driftPrincipal);
    const catalogDrift = createConfirmAudioGenerationService('https://maxvideoai.com', {
      paidGenerationEnabled: () => true,
      listCapabilities: () => ({ ...capabilities(), revision: 'changed-audio-catalogue' }),
      executeRun: async () => assert.fail('catalogue drift cannot execute'),
    });
    await assert.rejects(catalogDrift({ quoteId: drift.quoteId, confirmed: true }, driftPrincipal), (error: unknown) => (error as { code?: string }).code === 'QUOTE_EXPIRED');

    const pricePrincipal = identity('88');
    await seedWallet(pricePrincipal, 1000);
    const priceDrift = await prepare(sfxRequest, pricePrincipal);
    await pg.pool.query("UPDATE app_pricing_rules SET margin_percent=0.95, updated_at=clock_timestamp() WHERE id='default'");
    await assert.rejects(confirm({ quoteId: priceDrift.quoteId, confirmed: true }, pricePrincipal), (error: unknown) => (error as { code?: string }).code === 'QUOTE_EXPIRED');
    await pg.pool.query("UPDATE app_pricing_rules SET margin_percent=0.2, updated_at=clock_timestamp() WHERE id='default'");

    const refPrincipal = identity('89');
    await seedWallet(refPrincipal, 1000);
    await acceptReferenceRights(refPrincipal.userId, 'en');
    const assetId = 'ma_11111111111111111111111111111111';
    await pg.pool.query(`INSERT INTO media_assets
      (id,public_id,user_id,kind,url,mime_type,size_bytes,status,metadata)
      VALUES ('asset-voice',$1,$2,'audio','https://media.maxvideoai.com/ref.wav','audio/wav',2048,'ready',$3::jsonb)`,
    [assetId, refPrincipal.userId, JSON.stringify({ durationSec: 4.25 })]);
    const voiceQuote = await prepare({
      schemaVersion: 1, surface: 'audio', engineId: 'audio-voice-only', mode: 'voice_only',
      prompt: '', settings: { script: 'Hello from the exact owned voice.', voiceModel: 'seed' },
      references: [{ role: 'voice_sample', asset: { type: 'asset', assetId, kind: 'audio' } }], outputCount: 1,
    }, refPrincipal);
    await pg.pool.query('UPDATE media_assets SET deleted_at=clock_timestamp() WHERE public_id=$1', [assetId]);
    await assert.rejects(confirm({ quoteId: voiceQuote.quoteId, confirmed: true }, refPrincipal), (error: unknown) => (error as { code?: string }).code === 'QUOTE_EXPIRED');

    const ownerPrincipal = identity('90');
    await seedWallet(ownerPrincipal, 1000);
    const ownerQuote = await prepare(sfxRequest, ownerPrincipal);
    await assert.rejects(confirm({ quoteId: ownerQuote.quoteId, confirmed: true }, { ...ownerPrincipal, clientId: 'other-client' }), (error: unknown) => (error as { code?: string }).code === 'QUOTE_EXPIRED');

    const restrictedPrincipal = identity('92');
    await seedWallet(restrictedPrincipal, 1000);
    await pg.pool.query("INSERT INTO user_account_restrictions(user_id,reason) VALUES ($1,'fixture')", [restrictedPrincipal.userId]);
    await assert.rejects(prepare(sfxRequest, restrictedPrincipal), (error: unknown) => (error as { code?: string }).code === 'ACCOUNT_RESTRICTED');

    const limitedPrincipal = identity('93');
    await seedWallet(limitedPrincipal, 1000);
    await pg.pool.query('INSERT INTO mcp_spending_limits(user_id,per_generation_cents) VALUES ($1,4)', [limitedPrincipal.userId]);
    await assert.rejects(prepare(sfxRequest, limitedPrincipal), (error: unknown) => (error as { code?: string }).code === 'SPENDING_LIMIT_EXCEEDED');

    const wrongSurface = await videoQuotes.insertPreparedQuote({ userId: ownerPrincipal.userId, oauthClientId: ownerPrincipal.clientId,
      request: { schemaVersion: 1, surface: 'video', engineId: 'sora-2', mode: 't2v', prompt: 'Video', settings: { durationSec: 5 }, references: [], outputCount: 1 },
      requestHash: hashCanonicalGenerationRequest({ schemaVersion: 1, surface: 'video', engineId: 'sora-2', mode: 't2v', prompt: 'Video', settings: { durationSec: 5 }, references: [], outputCount: 1 }),
      catalogRevision: 'video-test', pricingSnapshot: { totalCents: 5 }, priceCents: 5, currency: 'USD', fundingMode: 'wallet' });
    await assert.rejects(confirm({ quoteId: wrongSurface.quoteId, confirmed: true }, ownerPrincipal), (error: unknown) => (error as { code?: string }).code === 'QUOTE_EXPIRED');

    const mixedPrincipal = identity('91');
    await seedWallet(mixedPrincipal, 1000);
    const videoRequest = { schemaVersion: 1 as const, surface: 'video' as const, engineId: 'sora-2', mode: 't2v' as const, prompt: 'Video', settings: { durationSec: 5 }, references: [], outputCount: 1 };
    const video = await videoQuotes.insertPreparedQuote({ userId: mixedPrincipal.userId, oauthClientId: mixedPrincipal.clientId,
      request: videoRequest, requestHash: hashCanonicalGenerationRequest(videoRequest), catalogRevision: 'video-test', pricingSnapshot: { totalCents: 40 },
      priceCents: 40, currency: 'USD', fundingMode: 'wallet' });
    await withDbTransaction(async tx => {
      const claimed = await videoQuotes.claimPreparedQuote({ quoteId: video.quoteId, userId: mixedPrincipal.userId, oauthClientId: mixedPrincipal.clientId, jobId: 'video-mixed-job' }, { executor: tx, claimedAt: new Date() });
      assert.ok(claimed);
    });
    await videoQuotes.markQuoteAccepted({ quoteId: video.quoteId, userId: mixedPrincipal.userId, oauthClientId: mixedPrincipal.clientId, jobId: 'video-mixed-job' });
    await pg.pool.query(`INSERT INTO mcp_spending_limits(user_id,daily_cents)
      VALUES ($1,100) ON CONFLICT(user_id) DO UPDATE SET daily_cents=100`, [mixedPrincipal.userId]);
    const mixedAudio = await prepare(sfxRequest, mixedPrincipal);
    await pg.pool.query('UPDATE mcp_spending_limits SET daily_cents=44 WHERE user_id=$1', [mixedPrincipal.userId]);
    await assert.rejects(confirm({ quoteId: mixedAudio.quoteId, confirmed: true }, mixedPrincipal), (error: unknown) => (error as { code?: string }).code === 'SPENDING_LIMIT_EXCEEDED');
    assert.equal((await pg.pool.query("SELECT count(*)::int AS n FROM app_receipts WHERE user_id=$1 AND type='charge'", [mixedPrincipal.userId])).rows[0].n, 0);
  });
});
