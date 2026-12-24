import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { acceptReferenceRights } from '../frontend/server/reference-rights';
import { getDb } from '../frontend/src/lib/db';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import { creatorOperationInputSchema } from '../frontend/src/lib/toolbox/creator-tools';
import { createCreatorOperationsService } from '../frontend/src/server/tools/creator-operations';
import { prepareCreatorProfile } from '../frontend/src/server/tools/creator-profiles';
import { creatorSourceFingerprint } from '../frontend/src/server/tools/creator-sources';
import { resolveStudioMedia } from '../frontend/src/server/studio/media-resolver';
import { startDisposablePostgres, createPaidGenerationTestSchema } from './helpers/disposable-postgres';
import { addTopup, ProviderHarness } from './helpers/mcp-paid-e2e-harness';

test('Motion, Lip Sync and Product Video bind duration, mode, profile and creator-specific price through confirmation', async t => {
  const pg = await startDisposablePostgres('creator-performance');
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = pg.databaseUrl;
  t.after(async () => {
    await getDb().end();
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
    await pg.cleanup();
  });
  const actor = { authMethod: 'toolbox-session' as const, userId: '10000000-0000-4000-8000-000000000103', clientId: null };
  await createPaidGenerationTestSchema(pg.pool);
  await acceptReferenceRights(actor.userId, 'en');
  for (const path of ['53_studio_media_generation_scope.sql', '69_toolbox_generation_scope.sql', '71_creator_operations.sql']) {
    await pg.pool.query(readFileSync('neon/migrations/' + path, 'utf8'));
  }
  await addTopup(pg.pool, actor.userId, 100000);
  await pg.pool.query('CREATE TABLE job_outputs (id text PRIMARY KEY,job_id text,user_id text,status text,kind text,url text)');
  await pg.pool.query(`CREATE TABLE media_assets(id text PRIMARY KEY,public_id text,user_id text,kind text,url text,
    mime_type text,size_bytes bigint,width int,height int,status text,deleted_at timestamptz,metadata jsonb,
    source_job_id text,source_output_id text,thumb_url text,preview_url text)`);
  const image = { type: 'asset', kind: 'image', assetId: 'ma_' + '1'.repeat(32) } as const;
  const video = { type: 'asset', kind: 'video', assetId: 'ma_' + '2'.repeat(32) } as const;
  const audio = { type: 'asset', kind: 'audio', assetId: 'ma_' + '3'.repeat(32) } as const;
  for (const item of [image, video, audio]) {
    const clip = item.kind === 'video';
    await pg.pool.query(`INSERT INTO media_assets(id,public_id,user_id,kind,url,mime_type,size_bytes,width,height,status,metadata)
      VALUES($1,$1,$2,$3,$4,$5,4096,720,1280,'ready',$6)`, [
      item.assetId, actor.userId, item.kind, 'https://cdn.maxvideoai.com/' + (clip ? 'test.mp4' : item.kind === 'audio' ? 'test.wav' : 'test.png'),
      clip ? 'video/mp4' : item.kind === 'audio' ? 'audio/wav' : 'image/png', JSON.stringify(item.kind !== 'image' ? { durationSec: 7.5 } : {}),
    ]);
  }
  const provider = new ProviderHarness(pg.pool);
  const { engine } = getFalEngineById('happywan')!;
  const runtime = {
    listPublicEngines: async () => [{ engine, surface: 'video' as const, publicModes: engine.modes, modeCaps: engine.modeCaps! }],
    resolveRequestExecutability: () => ({ executable: true as const, reason: 'available' as const }),
  };
  let measured = 7.5;
  const service = createCreatorOperationsService(actor, {
    enabled: true,
    generationOptions: {
      happyWanMedia: { audio: async (url, owner) => {
        assert.equal(owner, actor.userId);
        assert.equal(url, 'https://cdn.maxvideoai.com/test.wav');
        return measured;
      }, video: async (url, owner) => {
        assert.equal(owner, actor.userId);
        assert.equal(url, 'https://cdn.maxvideoai.com/test.mp4');
        return { width: 720, height: 1280, durationSec: measured, fps: 24 };
      } },
      prepareDependencies: runtime,
      confirmDependencies: { ...runtime, submitPaidGeneration: provider.submit },
    },
    dependencies: { prepare: async value => {
      const input = creatorOperationInputSchema.parse(value);
      return prepareCreatorProfile(input, await Promise.all(input.inputs.map(async entry => {
        const media = await resolveStudioMedia(actor.userId, entry.source);
        const clip = media.kind === 'video', voice = media.kind === 'audio';
        return { input: entry, asset: clip ? video : voice ? audio : image, url: media.url, fingerprint: creatorSourceFingerprint(media),
          facts: { kind: media.kind, width: 720, height: 1280, durationSec: clip || voice ? 7.5 : null, fps: clip ? 24 : null,
            hasAudio: clip || voice, audioDurationSec: clip || voice ? 7.5 : null, audioStartSec: 0, sizeBytes: 4096,
            mimeType: clip ? 'video/mp4' : voice ? 'audio/wav' : 'image/png' } };
      })));
    } },
  });
  for (const [toolId, profileId, mode, source] of [
    ['motion-transfer', 'motion-happywan-reference-v1', undefined, image],
    ['product-video-editor', 'product-video-happywan-v1', undefined, video],
    ['lip-sync', 'lip-photo-happywan-v1', 'photo', image],
    ['lip-sync', 'lip-video-happywan-v1', 'video', video],
  ] as const) {
    const fromImage = source === image;
    const lip = toolId === 'lip-sync';
    const input = {
      version: 1, toolId, profileId, settings: { resolution: '720p', ...(mode ? { mode } : {}) },
      inputs: [{ role: 'source', source },
        ...(lip ? [{ role: 'audio', source: audio }] : fromImage ? [{ role: 'motion', source: video }] : [])],
    };
    const quote = await service.prepare(input);
    const { operationId } = quote;
    assert.equal(quote.operation.expectedDurationSec, 7.5);
    assert.equal(quote.operation.profile.id, input.profileId);
    const { request_json: request, pricing_snapshot: snapshot } = (await pg.pool.query(
      'SELECT request_json, pricing_snapshot FROM mcp_generation_quotes WHERE quote_id=$1', [operationId])).rows[0];
    assert.equal(request.engineId, 'happywan');
    assert.equal(request.mode, fromImage ? 'ref2v' : 'v2v');
    assert.equal(request.settings.audio, lip);
    assert.equal(request.settings.durationSec, fromImage ? 8 : undefined);
    assert.equal(request.settings.aspectRatio, fromImage ? '9:16' : undefined);
    assert.equal(snapshot.canonicalPricing.meta.providerCostMultiplier, 2.2);
    assert.equal(snapshot.canonicalPricing.meta.toolId, input.toolId);
    assert.ok(snapshot.canonicalPricing.meta.providerCostExactCents > 0);
    const receipts = async (id: string) => (await pg.pool.query(
      "SELECT amount_cents, pricing_snapshot FROM app_receipts WHERE job_id=$1 AND type='charge'", [id])).rows;
    assert.equal((await receipts(operationId)).length, 0);
    await service.confirm({ operationId, confirmed: true });
    await service.confirm({ operationId, confirmed: true });
    assert.equal(provider.calls(operationId), 1);
    const rows = await receipts(operationId);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].amount_cents, quote.quote.price.amountCents);
    assert.deepEqual(rows[0].pricing_snapshot, snapshot.canonicalPricing);
    const next = await service.prepare(input);
    measured = 7.25;
    await assert.rejects(service.confirm({ operationId: next.operationId, confirmed: true }));
    assert.equal((await receipts(next.operationId)).length, 0);
    assert.equal(provider.calls(next.operationId), 0);
    measured = 7.5;
  }
});
