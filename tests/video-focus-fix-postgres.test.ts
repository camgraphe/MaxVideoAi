import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getDb } from '../frontend/src/lib/db';
import { creatorOperationInputSchema } from '../frontend/src/lib/toolbox/creator-tools';
import { resolveOwnedReferenceAssetForActor } from '../frontend/src/server/agent-api/reference-assets';
import { studioReferenceFingerprint } from '../frontend/src/server/agent-api/generation-actor';
import { resolveStudioMedia } from '../frontend/src/server/studio/media-resolver';
import { confirmCreatorSpecialist, prepareCreatorSpecialistQuote } from '../frontend/src/server/tools/creator-operations-specialist';
import { refreshCreatorSpecialist } from '../frontend/src/server/tools/creator-operations-specialist-provider';
import { readCreatorOperation } from '../frontend/src/server/tools/creator-operations-store';
import { prepareCreatorProfile } from '../frontend/src/server/tools/creator-profiles';
import { creatorSourceFingerprint } from '../frontend/src/server/tools/creator-sources';
import { createPaidGenerationTestSchema, startDisposablePostgres } from './helpers/disposable-postgres';
import { addTopup } from './helpers/mcp-paid-e2e-harness';

test('Focus Fix prepares and claims one OAuth-scoped quote against the migrated database', async t => {
  const pg = await startDisposablePostgres('creator-focus');
  const environment = {
    DATABASE_URL: pg.databaseUrl, CREATOR_FOCUS_FIX_ENABLED: '1', TOPAZ_API_KEY: 'test-key-not-sent',
    CREATOR_FOCUS_FIX_CREDIT_COST_CENTS: '10',
  };
  const old = Object.entries(environment).map(([key, value]) => {
    const previous = process.env[key]; process.env[key] = value; return [key, previous] as const;
  });
  t.after(async () => {
    await getDb().end();
    for (const [key, previous] of old) {
      if (previous === undefined) delete process.env[key]; else process.env[key] = previous;
    }
    await pg.cleanup();
  });
  await createPaidGenerationTestSchema(pg.pool);
  for (const migration of ['53_studio_media_generation_scope.sql', '69_toolbox_generation_scope.sql', '71_creator_operations.sql', '74_creator_lipsync_pricing.sql']) {
    await pg.pool.query(readFileSync(`neon/migrations/${migration}`, 'utf8'));
  }
  await pg.pool.query('CREATE TABLE profiles(id text PRIMARY KEY, preferred_currency text)');
  await addTopup(pg.pool, 'owner', 10000);
  await pg.pool.query('CREATE TABLE job_outputs(id text PRIMARY KEY,job_id text,user_id text,status text,kind text,url text)');
  await pg.pool.query('CREATE TABLE media_assets(id text PRIMARY KEY,public_id text,user_id text,kind text,url text,mime_type text,size_bytes bigint,width int,height int,status text,deleted_at timestamptz,metadata jsonb,source_job_id text,source_output_id text,thumb_url text,preview_url text)');
  const asset = { type: 'asset' as const, assetId: 'ma_11111111111111111111111111111111', kind: 'video' as const };
  await pg.pool.query(`INSERT INTO media_assets(id,public_id,user_id,kind,url,mime_type,size_bytes,width,height,status,metadata)
    VALUES ('video',$1,'owner','video','https://cdn.maxvideoai.com/focus.mp4','video/mp4',1234,1920,1080,'ready','{"durationSec":5}')`, [asset.assetId]);
  const actor = { authMethod: 'oauth' as const, userId: 'owner', clientId: 'host-a', emailVerified: true };
  const input = creatorOperationInputSchema.parse({ version: 1, toolId: 'video-focus-fix', inputs: [{ role: 'source', source: asset }], settings: { strength: 'strong' } });
  const owned = await resolveStudioMedia(actor.userId, asset);
  const snapshot = {
    ...prepareCreatorProfile(input, [{ input: input.inputs[0], asset, url: owned.url, fingerprint: creatorSourceFingerprint(owned),
      facts: { kind: 'video', width: 1920, height: 1080, durationSec: 5, hasAudio: false, fps: 25, sizeBytes: 1234, mimeType: 'video/mp4' } }]),
    referenceFingerprint: studioReferenceFingerprint([{ ...await resolveOwnedReferenceAssetForActor(actor, asset.assetId), role: 'source' }]),
  };
  const dependencies = { storageReady: () => true, providerReady: () => true };
  await assert.rejects(prepareCreatorSpecialistQuote(actor, snapshot, true, dependencies), { code: '23514' });
  const migration = readFileSync('neon/migrations/110_creator_video_focus_fix.sql', 'utf8');
  await pg.pool.query(migration);
  const quote = await prepareCreatorSpecialistQuote(actor, snapshot, true, dependencies);
  assert.equal((await readCreatorOperation(actor, quote.quoteId)).tool_id, 'video-focus-fix');
  assert.equal((await pg.pool.query("SELECT count(*)::int AS count FROM app_receipts WHERE type='charge'")).rows[0].count, 0);
  await assert.rejects(confirmCreatorSpecialist({ ...actor, clientId: 'host-b' }, quote.quoteId, true, dependencies));
  let submissions = 0;
  const submission = { ...dependencies, submit: async (request: { endpoint: string }) => {
    assert.equal(request.endpoint, 'topaz-video-express');
    submissions++;
    return { kind: 'accepted' as const, requestId: '12345678-1234-4234-8234-123456789abc' };
  } };
  await Promise.all([confirmCreatorSpecialist(actor, quote.quoteId, true, submission), confirmCreatorSpecialist(actor, quote.quoteId, true, submission)]);
  assert.equal(submissions, 1);
  await pg.pool.query(migration);
  const job = (await pg.pool.query('SELECT engine_id, provider, payment_status FROM app_jobs WHERE job_id=$1', [quote.quoteId])).rows[0];
  assert.deepEqual(job, { engine_id: 'toolbox-focus-fix', provider: 'topaz', payment_status: 'paid_wallet' });
  const operation = await readCreatorOperation(actor, quote.quoteId);
  const observe = { pollTopaz: async () => ({ kind: 'failed' as const }) };
  await Promise.all([refreshCreatorSpecialist(actor, operation, observe), refreshCreatorSpecialist(actor, operation, observe)]);
  const receipts = (await pg.pool.query('SELECT type, amount_cents FROM app_receipts WHERE job_id=$1 ORDER BY type', [quote.quoteId])).rows;
  assert.deepEqual(receipts, [{ type: 'charge', amount_cents: quote.price.amountCents }, { type: 'refund', amount_cents: quote.price.amountCents }]);
});
