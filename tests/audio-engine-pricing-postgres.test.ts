import assert from 'node:assert/strict';
import test from 'node:test';
import { startDisposablePostgres } from './helpers/disposable-postgres';
import { audioPolicyAction } from '../frontend/app/(core)/admin/pricing/_lib/audio-policy';
import { AUDIO_PACK_VALUES, buildAudioPricingPresentation, type AudioPricingInput } from '../frontend/src/lib/audio-generation';
import { getDb } from '../frontend/src/lib/db';
import { getVersionedPricingPolicy } from '../frontend/src/lib/pricing-policy-defaults';
import { loadPricingPolicyOverrides } from '../frontend/src/lib/pricing-rule-store';
import { ensureBillingCoreSchema } from '../frontend/src/lib/schema/billing-core-schema';
import { assertExpectedAudioQuote, prepareAudioRun } from '../frontend/src/server/audio/prepare-audio';
import { computeCanonicalAudioBillingSnapshot } from '../frontend/server/pricing/quote-billing';
import { computeCurrentAudioSnapshot } from '../frontend/server/pricing/quote-public';
import { DEFAULT_POLICY_SERVICE_DEPENDENCIES } from '../frontend/server/pricing-admin/policy-dependencies';
import { confirmPricingPolicyChange, loadPricingPolicyInventory, previewPricingPolicyChange } from '../frontend/server/pricing-admin/policy-service';
import { buildAdminAudioReferenceInputs } from '../frontend/server/pricing-admin/product-policy-scenarios';
import { revalidatePricingChangeSurfaces } from '../frontend/server/pricing-admin/revalidation';

test('Audio ×3 first install and audited change on an existing global + voice policy', { timeout: 120_000 }, async t => {
  const database = await startDisposablePostgres('audio-base');
  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = database.databaseUrl;
  t.after(async () => {
    await getDb().end();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    await database.cleanup();
  });
  const sql = (text: string) => database.pool.query(text).then(result => result.rows);
  const local = await sql("SELECT current_setting('listen_addresses') AS address, current_setting('unix_socket_directories') AS socket");
  assert.equal(local[0].address, '');
  assert.match(local[0].socket, /audio-base-/);
  const actor = '11111111-1111-4111-8111-111111111111';
  const paths = new Set<string>();
  const deps = {
    ...DEFAULT_POLICY_SERVICE_DEPENDENCIES,
    loadManualTariffsActive: async () => true,
    revalidate: (preview: Parameters<typeof revalidatePricingChangeSurfaces>[0]) =>
      revalidatePricingChangeSurfaces(preview, path => paths.add(path)),
  };
  const rows = () => sql('SELECT * FROM app_pricing_rules ORDER BY id');
  const music: AudioPricingInput = { pack: 'music_only', durationSec: 30, musicModel: 'lyria-3.5' };
  const current = async () => (await computeCurrentAudioSnapshot(music)).totalCents;
  await ensureBillingCoreSchema();
  await ensureBillingCoreSchema();
  const versioned = getVersionedPricingPolicy().rules.find(rule => rule.engineId === 'audio-generation')!;
  const installed = (await loadPricingPolicyOverrides()).rules.filter(rule => rule.engineId === 'audio-generation');
  assert.equal(installed.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(installed[0])), { ...versioned, id: 'admin-audio-generation' });
  assert.equal(await current(), 30);

  // Recreate the prior commercial selectors. A normal schema check must not change this price.
  await sql("DELETE FROM app_pricing_rules WHERE engine_id='audio-generation'");
  await sql("UPDATE app_pricing_rules SET margin_percent=.3, surcharge_audio_percent=0, surcharge_upscale_percent=0 WHERE id='default'");
  await sql(`INSERT INTO app_pricing_rules(id,engine_id,mode,resolution,margin_percent,currency,compatibility_profile)
    VALUES ('voice','audio-generation','voice_only','audio',2,'USD','audio-tripled-rounded')`);
  const original = await rows();
  await ensureBillingCoreSchema();
  assert.deepEqual(await rows(), original);
  assert.equal(await current(), 15);
  const env = { FAL_KEY: 'offline' };
  const body = { ...music, mood: 'dreamy' as const, prompt: 'A slow jazz theme with upright bass' };
  const old = await prepareAudioRun(body, actor, { env });
  const inventory = await loadPricingPolicyInventory(deps);
  const action = audioPolicyAction(inventory);
  assert.equal(audioPolicyAction({ ...inventory, databaseStatus: 'unavailable' }), null);
  assert.ok(action?.kind === 'preview' && action.proposal.operation === 'create');
  const scope = inventory.rows.find(row => row.selector.engineId === 'audio-generation' && !row.selector.mode)!;
  const conflicting = { ...scope, databaseOverride: { ...scope.versionedRule!, id: 'special', mode: 'song', marginPercent: .3 } };
  assert.deepEqual(audioPolicyAction({ ...inventory, rows: [...inventory.rows, conflicting] }), { kind: 'exception', ruleId: 'special' });
  const collision = { ...scope, databaseOverride: { ...scope.databaseOverride!, id: 'admin-audio-generation' } };
  assert.equal(audioPolicyAction({ ...inventory, rows: [collision] })?.kind, 'exception');
  const existing = { ...scope, databaseOverride: { ...scope.versionedRule!, id: 'custom-audio', marginPercent: 1 } };
  const update = audioPolicyAction({ ...inventory, rows: [existing] });
  assert.ok(update?.kind === 'preview' && update.proposal.operation === 'update');
  assert.equal(update.proposal.targetId, 'custom-audio');
  assert.equal(update.proposal.rule.marginPercent, 2);
  const { proposal } = action;
  assert.deepEqual(proposal.rule, {
    id: 'admin-audio-generation', engineId: 'audio-generation', marginPercent: 2, marginFlatCents: 0,
    currency: 'USD', compatibilityProfile: 'audio-tripled-rounded', surchargeAudioPercent: 0, surchargeUpscalePercent: 0,
  });
  const preview = await previewPricingPolicyChange(proposal, deps);
  assert.deepEqual(await rows(), original);
  assert.deepEqual(preview.warnings, []);
  assert.ok(preview.rows.every(row => row.scenarioLabel && !row.scenarioLabel.startsWith('admin-audio:')));
  assert.ok(preview.rows.some(row => row.scenarioLabel?.includes('Bruitage · Stable Audio 3 Medium · 10 s')));
  assert.ok(preview.rows.every(row => row.engineId === 'audio-generation' && row.deltaCents >= 0));
  assert.deepEqual(new Set(preview.rows.map(row => row.scenarioId.split(':')[1])),
    new Set(AUDIO_PACK_VALUES.filter(pack => pack !== 'voice_only')));
  assert.ok(preview.affectedScenarioIds.some(id => id.startsWith('admin-audio:voice_only:')));
  assert.ok(preview.rows.some(row => row.currentTotalCents === 15 && row.proposedTotalCents === 30));
  await assert.rejects(confirmPricingPolicyChange(proposal, 'stale', actor, deps), { code: 'preview_stale' });
  assert.deepEqual(await rows(), original);
  const confirmation = await confirmPricingPolicyChange(proposal, preview.previewFingerprint, actor, deps);
  assert.equal(confirmation.committed, true);
  assert.deepEqual(confirmation.operationalWarnings, []);
  assert.ok(['/pricing', '/fr/tarifs', '/es/precios'].every(path => paths.has(path)));
  assert.equal(await current(), 30);
  assert.deepEqual((await rows()).filter(row => row.id !== proposal.rule.id), original);
  assert.equal(audioPolicyAction(await loadPricingPolicyInventory(deps))?.kind, 'current');
  await assert.rejects(confirmPricingPolicyChange(proposal, preview.previewFingerprint, actor, deps));
  assert.equal((await sql('SELECT * FROM app_pricing_change_events')).length, 1);

  const fresh = await prepareAudioRun(body, actor, { env });
  const oldApproval = { totalCents: old.pricingSnapshot.totalCents, currency: 'USD', expiresAt: Date.now() + 60_000, inputKey: old.inputKey };
  const actual = { inputKey: fresh.inputKey, pricing: fresh.pricingSnapshot };
  assert.throws(() => assertExpectedAudioQuote(oldApproval, actual), { code: 'audio_quote_stale' });
  assert.doesNotThrow(() => assertExpectedAudioQuote({ ...oldApproval, totalCents: 30 }, actual));
  assert.equal((await sql('SELECT * FROM app_jobs')).length, 0);

  const seen = new Set<string>();
  for (const seconds of [3, 5, 10, 30, 60, 120, 184]) {
    for (const { id, input } of buildAdminAudioReferenceInputs(seconds)) {
      seen.add(input.pack);
      const cost = buildAudioPricingPresentation(input).vendorSubtotalCents;
      const snapshot = await computeCanonicalAudioBillingSnapshot(input);
      assert.equal(snapshot.margin.percentApplied, 2, id);
      assert.equal(snapshot.totalCents, 5 * Math.ceil((cost * 3 - 1e-9) / 5), id);
      assert.equal((await computeCurrentAudioSnapshot(input)).totalCents, snapshot.totalCents, id);
    }
  }
  assert.deepEqual(seen, new Set(AUDIO_PACK_VALUES));

  const rollback = { operation: 'rollback' as const, targetId: proposal.rule.id, eventId: confirmation.event.id };
  const reverse = await previewPricingPolicyChange(rollback, deps);
  await confirmPricingPolicyChange(rollback, reverse.previewFingerprint, actor, deps);
  await ensureBillingCoreSchema();
  assert.deepEqual(await rows(), original);
  assert.equal(await current(), 15);
  assert.deepEqual((await sql('SELECT operation FROM app_pricing_change_events ORDER BY created_at')).map(row => row.operation), ['create', 'rollback']);
});
