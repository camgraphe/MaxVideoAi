import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CREATOR_CREDIT_MODELS, creatorCreditGenerationEligible, spendableCreatorCents } from '../frontend/lib/creator-credit-engines';
import catalog from '../frontend/config/engine-catalog.json';
import { creatorWorkspaceEngines, creatorWorkspaceHref, creatorWorkspaceScope } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-creator-mode';
import { resolveRecalledWorkspaceEngine } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-recall-engine';
import type { EngineCaps } from '../frontend/types/engines';
import { createPaidGenerationTestSchema, startDisposablePostgres } from './helpers/disposable-postgres';

test('creator picker intersects runtime catalog, mode controls and funding rules', () => {
  const available = catalog.map(record => ({ ...record.engine, id: record.engineId, label: record.marketingName,
    availability: 'available', modeCaps: Object.fromEntries(record.modes.map(row => [row.mode, row.ui])),
  })) as unknown as EngineCaps[];
  const eligible = creatorWorkspaceEngines(available);
  assert.deepEqual(eligible.map(engine => engine.id).sort(), CREATOR_CREDIT_MODELS.map(model => model.engineId).sort());
  for (const model of CREATOR_CREDIT_MODELS) {
    const engine = eligible.find(e => e.id === model.engineId)!;
    assert.equal(engine.label, model.label);
    assert.deepEqual([...engine.resolutions].sort(), [...model.resolutions].sort());
    assert.equal(new Set(model.resolutions).size, model.resolutions.length);
  }
  const map = new Map(eligible.map(engine => [engine.id, engine]));
  for (const id of ['seedance-2-5', 'unrecognized-old-engine', null]) {
    assert.throws(() => resolveRecalledWorkspaceEngine(id, eligible, map, true), /unavailable/);
  }
  if (!eligible.length) return;
  const sample = eligible[0];
  assert.equal(resolveRecalledWorkspaceEngine(sample.id, eligible, map, true), sample);
  const restricted = creatorWorkspaceEngines([{ ...sample, resolutions: ['480p', '1080p'], modes: ['t2v', 'i2v'],
    modeCaps: { t2v: { modes: ['t2v'], resolution: ['480p', '1080p'] }, i2v: { modes: ['i2v'], resolution: ['1080p'] } },
    inputSchema: { optional: [{ id: 'resolution', label: 'Resolution', type: 'enum', values: ['480p','1080p'], default: '1080p' }] },
  }])[0];
  assert.deepEqual(restricted.resolutions, ['480p']);
  assert.deepEqual(restricted.modes, ['t2v']);
  assert.equal(restricted.modeCaps?.i2v, undefined);
  assert.equal(creatorWorkspaceEngines([{ ...sample, modeCaps: undefined }])[0].modeCaps, undefined);
  assert.deepEqual(restricted.modeCaps?.t2v?.resolution, ['480p']);
  assert.equal(restricted.inputSchema?.optional?.[0].default, '480p');
  assert.deepEqual(creatorWorkspaceEngines([{ ...sample, availability: 'paused' }, { ...sample, resolutions: ['1080p'] }]), []);
  assert.equal(creatorWorkspaceHref('/app?engine=x#model', true), '/app?engine=x&creator=1#model');
  assert.equal(creatorWorkspaceHref('/app?creator=1', true), '/app?creator=1');
  assert.equal(creatorWorkspaceHref('/app', false), '/app');
  assert.equal(creatorWorkspaceHref('/app/image', true), '/app/image');
  assert.notEqual(creatorWorkspaceScope('owner', true), creatorWorkspaceScope('owner'));
  assert.notEqual(creatorWorkspaceScope('owner', true), creatorWorkspaceScope('other', true));
});

test('Postgres settlement and web funding agree across the actual catalogue and unknown inputs', async () => {
  const pg = await startDisposablePostgres('creator-model-policy');
  try {
    await createPaidGenerationTestSchema(pg.pool);
    const migration = readFileSync('neon/migrations/111_creator_wallet.sql', 'utf8');
    const generated = execFileSync(process.execPath, ['scripts/creator-sync-models.mjs'], { encoding: 'utf8' }).trim();
    assert.ok(migration.includes(generated), 'Run creator-sync-models after editing the unpublished list.');
    await pg.pool.query(migration);
    const engines = [...new Set(catalog.map(row => row.engineId)), 'unlisted', null];
    const resolutions = [...new Set(catalog.flatMap(row => row.engine.resolutions)), 'auto', '1080p', '4k', 'unknown', '', null];
    const { rows } = await pg.pool.query<{ engine: string | null; resolution: string | null; eligible: boolean }>(
      'SELECT engine, resolution, creator_wallet_generation_eligible(engine,resolution) AS eligible FROM unnest($1::text[]) engine CROSS JOIN unnest($2::text[]) resolution',
      [engines, resolutions],
    );
    for (const { engine, resolution, eligible } of rows) {
      assert.equal(eligible, creatorCreditGenerationEligible(engine, resolution), JSON.stringify({ engine, resolution }));
      assert.equal(spendableCreatorCents(engine, 75, resolution), eligible ? 75 : 0);
    }
  } finally { await pg.cleanup(); }
});
