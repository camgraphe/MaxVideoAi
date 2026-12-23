import assert from 'node:assert/strict';
import test from 'node:test';
import { createPaidGenerationTestSchema, startDisposablePostgres } from './helpers/disposable-postgres';
import { getDb } from '../frontend/src/lib/db';
import { getDefaultModelMap, resolveEngineIdFromModelSlug, resolveFalModelId } from '../frontend/src/lib/fal-catalog';
import { FAL_PROXY_ALLOWED_ENDPOINTS } from '../frontend/src/lib/fal-model-policy';
import { getUpscaleToolMediaType } from '../frontend/server/fal-webhook-engine';
import { getUpscaleToolEngine, listUpscaleToolEngines } from '../frontend/src/config/tools-upscale-engines';
import { isWorkspaceModelCertifiedForBlock } from '../frontend/app/(core)/(workspace)/app/studio/_shared/_lib/models/workspace-model-certification';
import { quoteToolboxRequest } from '../frontend/src/server/tools/toolbox-quote';
import { runUpscaleToolBase } from '../frontend/src/server/tools/upscale';
import { createAtomicInitialUpscaleJob } from '../frontend/src/server/tools/upscale-job-persistence';
import { upscaleRequestIdentity } from '../frontend/src/server/tools/upscale-acceptance';
import { acceptVideoUpscale } from '../frontend/src/server/tools/upscale-video-submission';

const engine = getUpscaleToolEngine('flashvsr-video', 'video');

test('discontinued upscale is absent from new selections, proxies and Studio but a webhook can still resolve it', async () => {
  assert.equal(engine.retired, true);
  assert.deepEqual(listUpscaleToolEngines('video').map(e => e.id), ['seedvr-video', 'topaz-video']);
  assert.ok(!listUpscaleToolEngines().includes(engine));
  assert.ok(!FAL_PROXY_ALLOWED_ENDPOINTS.includes(engine.falModelId));
  assert.equal(getDefaultModelMap()[engine.id], undefined);
  for (const profile of [engine, ...listUpscaleToolEngines('video')]) {
    assert.equal(isWorkspaceModelCertifiedForBlock({
      modelId: profile.billingProductKey, presetId: 'upscale-video', workflowType: 'video_upscale',
    }), !profile.retired);
    assert.equal(getUpscaleToolMediaType(profile.id), 'video');
    assert.equal(await resolveEngineIdFromModelSlug(profile.falModelId), profile.id);
    assert.equal(await resolveFalModelId(profile.id), profile.falModelId);
  }
});

test('retirement stops a new quote, probe, charge and submission while preserving accepted retries', { timeout: 60_000 }, async t => {
  const database = await startDisposablePostgres('upscale-retirement');
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = database.databaseUrl;
  t.after(async () => {
    await getDb().end();
    if (previous) process.env.DATABASE_URL = previous;
    else delete process.env.DATABASE_URL;
    await database.cleanup();
  });
  await createPaidGenerationTestSchema(database.pool);
  await database.pool.query("INSERT INTO app_receipts (user_id,type,amount_cents,currency) VALUES ('alice','topup',1000,'USD')");
  const input = {
    userId: 'alice', requestId: 'old_flash_vsr_1234', mediaType: 'video', mediaUrl: 'https://example.com/input.mp4',
    engineId: 'flashvsr-video', mode: 'factor', upscaleFactor: 2, targetResolution: '1080p', outputFormat: 'mp4',
  } as const;
  const { jobId, fingerprint } = upscaleRequestIdentity(input);
  let probes = 0;
  const deps = { detectVideoMetadata: async () => { probes++; return null; } };
  const counts = async () => (await database.pool.query(
    "SELECT (SELECT count(*) FROM app_jobs) AS jobs, (SELECT count(*) FROM app_receipts WHERE type='charge') AS charges"
  )).rows[0];
  await assert.rejects(quoteToolboxRequest({ ...input, toolId: 'upscale' }, input.userId), { status: 410, code: 'engine_retired' });
  await assert.rejects(runUpscaleToolBase(input, deps), { status: 410, code: 'engine_retired' });
  await assert.rejects(acceptVideoUpscale(engine, {}, { jobId, fingerprint }), { status: 410, code: 'engine_retired' });
  assert.deepEqual(await counts(), { jobs: '0', charges: '0' });
  await createAtomicInitialUpscaleJob({
    userId: input.userId, jobId, requestFingerprint: fingerprint, description: 'archived upscale',
    amountCents: 220, currency: 'USD', billingProductKey: engine.billingProductKey, pricingSnapshotJson: '{}',
    applicationFeeCents: null, vendorAccountId: null, engineId: engine.id, engineLabel: engine.label, durationSec: 6,
    promptSummary: 'upscale', settingsSnapshotJson: JSON.stringify({ requestFingerprint: fingerprint }), preferredCurrency: 'usd',
  });
  assert.equal((await runUpscaleToolBase(input, deps)).status, 'pending');
  await database.pool.query("UPDATE app_jobs SET status='completed', video_url='https://example.com/output.mp4' WHERE job_id=$1", [jobId]);
  const replay = await runUpscaleToolBase(input, deps);
  assert.equal(replay.status, 'completed');
  assert.equal(replay.engineId, engine.id);
  assert.equal(replay.pricing.totalCents, 220);
  assert.equal(replay.output?.url, 'https://example.com/output.mp4');
  await assert.rejects(runUpscaleToolBase({ ...input, upscaleFactor: 4 }, deps), { status: 409, code: 'idempotency_conflict' });
  assert.equal(probes, 0);
  assert.deepEqual(await counts(), { jobs: '1', charges: '1' });
});
