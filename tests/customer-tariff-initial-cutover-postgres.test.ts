import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { startDisposablePostgres } from './helpers/disposable-postgres';
import { withHistoricalCustomerTariffCatalogue } from './helpers/historical-customer-tariff-catalogue';
import { withDbTransaction } from '../frontend/src/lib/db';
import { ENV } from '../frontend/src/lib/env';
import { loadPricingPolicyOverridesWithExecutor } from '../frontend/src/lib/pricing-rule-store';
import { collectEffectiveCustomerTariffBaseline } from '../frontend/lib/pricing-audit/manual-tariff-coverage';
import { continuousInputTariffSelector } from '../frontend/src/lib/pricing-manual-scenario';
import { auditReviewedCustomerTariffSeed } from '../frontend/server/pricing/customer-tariff-reviewed-seed';
import { prepareSeedanceWorkflowTariffSeed } from '../frontend/server/pricing/seedance-workflow-tariffs';
import { computeCanonicalBillingSnapshot } from '../frontend/server/pricing/quote-billing';
import { collectCustomerTariffCutoverCheckpoints, cutoverDigest, type CustomerTariffCutoverRelease,
  type CutoverApprovedChange } from '../frontend/server/pricing/customer-tariff-cutover-evidence';
import { captureCustomerTariffCutoverBindings, activateInitialCustomerTariffGrid,
  rollbackInitialCustomerTariffGrid, withPricingCutoverTransaction } from '../frontend/server/pricing/customer-tariff-cutover';
import { pricingCutoverTarget } from '../frontend/server/pricing/cutover-target';
import { collectInitialCustomerTariffCoverage, computeCustomerTariffInitializationBaseline } from '../frontend/server/pricing/customer-tariff-initialization-baseline';
import { customerTariffCellId } from '../frontend/server/pricing/customer-tariff-seed';

const actor = '11111111-1111-4111-8111-111111111111';
const key = (value: object) => JSON.stringify(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)));
const digest = (value: string) => createHash('sha256').update(value).digest('hex');

test('initial cutover is atomic, validates the actual reader, and rollback preserves all financial history', async t => withHistoricalCustomerTariffCatalogue(async () => {
  // Replay the historical catalogue; Kling V4, Nano21 and HappyWan have separate native tariffs.
  // This synthetic rehearsal checks atomicity, not elapsed CI time. Mock only
  // Date so slow hosts do not expire its fixture; real database timers still run.
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const db = await startDisposablePostgres('initial-pricing-cutover');
  const previous = { DATABASE_URL: process.env.DATABASE_URL, NODE_ENV: process.env.NODE_ENV, PRICING_SANDBOX: process.env.PRICING_SANDBOX };
  const routes = { SEEDANCE_2_PROVIDER: ENV.SEEDANCE_2_PROVIDER, SEEDANCE_FAST_PROVIDER: ENV.SEEDANCE_FAST_PROVIDER,
    SEEDANCE_2_5_PROVIDER: ENV.SEEDANCE_2_5_PROVIDER, SEEDANCE_2_5_BYTEPLUS_ENABLED: ENV.SEEDANCE_2_5_BYTEPLUS_ENABLED };
  Object.assign(process.env, { DATABASE_URL: db.databaseUrl, NODE_ENV: 'development', PRICING_SANDBOX: '1' });
  Object.assign(ENV, { SEEDANCE_2_PROVIDER: 'byteplus_modelark', SEEDANCE_FAST_PROVIDER: 'byteplus_modelark',
    SEEDANCE_2_5_PROVIDER: 'byteplus_modelark', SEEDANCE_2_5_BYTEPLUS_ENABLED: 'true' });
  const target = pricingCutoverTarget({ DATABASE_URL: db.databaseUrl });
  const transaction = <T>(work: Parameters<typeof withDbTransaction<T>>[0]) => withDbTransaction(work, { pool: db.pool });
  try {
    await db.pool.query(`CREATE TABLE app_pricing_rules (id text PRIMARY KEY, engine_id text, mode text, resolution text,
      margin_percent numeric, margin_flat_cents integer, surcharge_audio_percent numeric, surcharge_upscale_percent numeric,
      currency text, compatibility_profile text, vendor_account_id text, effective_from timestamptz, updated_at timestamptz, updated_by uuid);
      INSERT INTO app_pricing_rules (id,margin_percent,margin_flat_cents,surcharge_audio_percent,surcharge_upscale_percent,currency)
      VALUES ('default',.3,0,.2,.5,'USD');
      CREATE TABLE user_roles (user_id uuid PRIMARY KEY,role text NOT NULL);
      INSERT INTO user_roles VALUES ('${actor}','admin');
      CREATE TABLE app_billing_products (product_key text PRIMARY KEY,surface text,label text,currency text,unit_kind text,unit_price_cents integer,active boolean,metadata jsonb);
      INSERT INTO app_billing_products VALUES ('historic-product','toolbox','Historic product','USD','run',8,true,'{}');
      CREATE TABLE historical_paid_snapshots (id text PRIMARY KEY,snapshot jsonb);
      INSERT INTO historical_paid_snapshots VALUES ('paid-quote','{"totalCents":13,"rule":"old"}');`);
    for (const name of ['08_admin_controls.sql','09_engine_settings.sql','27_pricing_admin_cockpit.sql','54_customer_tariff_cells.sql',
      '55_customer_tariff_versions.sql','58_customer_tariff_bulk_interval_lock.sql','61_customer_tariff_cutover_events.sql']) {
      await db.pool.query(readFileSync(`neon/migrations/${name}`, 'utf8'));
    }
    const bindings = await transaction(e => captureCustomerTariffCutoverBindings(e, target.databaseIdentity));
    const policy = await transaction(loadPricingPolicyOverridesWithExecutor);
    assert.equal(policy.status, 'loaded');
    if (policy.status !== 'loaded') throw new Error('Fixture policy unavailable');
    const coverage = collectInitialCustomerTariffCoverage();
    // Keep historical coverage and each reviewed expansion explicit.
    const maxCells = coverage.scenarios.filter(row => row.modelId === 'flux-3-max').length;
    assert.equal(maxCells, 128, 'four modes × sixteen integer durations × two resolutions');
    const lumaModifyExtraCells = coverage.scenarios.filter(row => row.modelId === 'luma-ray-3-2'
      && row.context.mode === 'v2v' && ![5, 10].includes(row.context.durationSec)).length;
    assert.equal(lumaModifyExtraCells, 36, 'twelve additional source-duration classes × three resolutions');
    const additiveCells = 13 + 3 + 48 + 3 + 6 + 4 + 12;
    assert.equal(additiveCells, 89);
    assert.equal(collectCustomerTariffCutoverCheckpoints().filter(row => row.kind !== 'new_offer').length, 26982);
    const expectedCheckedQuotes = 26818 + maxCells + lumaModifyExtraCells + additiveCells;
    const expectedCandidateCells = 14829 + maxCells + lumaModifyExtraCells + additiveCells;
    assert.equal(collectCustomerTariffCutoverCheckpoints().length, expectedCheckedQuotes,
      'Review inventory changes before running the exhaustive monetary replay');
    assert.equal(collectCustomerTariffCutoverCheckpoints().filter(row => row.scenario.modelId === 'flux-3-max').length, maxCells);
    const inactive = { status: 'loaded' as const, active: false, revision: 0, databaseCells: [], versionedCells: [] };
    const quoteLegacy = (scenario: typeof coverage.scenarios[number]) => computeCustomerTariffInitializationBaseline(scenario.context, policy);
    const baseline = await collectEffectiveCustomerTariffBaseline({ at: new Date().toISOString(), registryHash: bindings.registryHash,
      databaseIdentity: bindings.databaseIdentity, scenarios: coverage.scenarios, quote: quoteLegacy });
    const captured = { ...baseline, databaseRulesHash: digest(JSON.stringify([...policy.rules].sort((a,b) => a.id.localeCompare(b.id)))) };
    const input = { baseline: captured, scenarios: coverage.scenarios, registryHash: bindings.registryHash, coverageGaps: coverage.gaps,
      policy, approvedSeedanceMarginPolicy: 'preserve_positive_variant_margin' as const,
      approvedSeedanceLasPolicy: 'reviewed_2_5x_las_list' as const };
    const first = await auditReviewedCustomerTariffSeed(input);
    const audited = await auditReviewedCustomerTariffSeed({ ...input, approvedGptImage25ReferenceFloor: {
      capturedAt: baseline.at, registryHash: bindings.registryHash, databaseRulesHash: captured.databaseRulesHash, databaseIdentity: bindings.databaseIdentity,
      changes: first.settlementGuardFailures.map(row => ({ scenarioId: row.scenarioId, currentCustomerCents: row.customerCents,
        proposedCustomerCents: row.referenceCeilCents })) } });
    assert.equal(audited.settlementGuardFailures.length, 0);
    t.diagnostic('Complete reviewed fixture seed prepared.');
    const active = { ...inactive, active: true, revision: 1, databaseCells: audited.cells };
    const workflow = await prepareSeedanceWorkflowTariffSeed({ normalScenarios: coverage.scenarios, state: active, policy });
    const cells = [...audited.cells, ...workflow.cells];
    for (const point of collectCustomerTariffCutoverCheckpoints().filter(row => row.kind === 'ordinary' && row.currentStatus === 'unavailable')) {
      const selector = continuousInputTariffSelector(point.scenario.selector)!;
      cells.push({ id: customerTariffCellId(Object.entries(selector).map(([k,v]) => `${k}=${encodeURIComponent(v)}`).join('|')),
        selector, source: 'database', version: 1, currency: 'USD', effectiveFrom: baseline.at,
        price: { kind: 'fixed', customerCents: (await quoteLegacy(point.scenario)).totalCents } });
    }
    const indexed = new Map(cells.map(cell => [key(cell.selector),cell]));
    const checkpoints: CustomerTariffCutoverRelease['checkpoints'] = [];
    const approvedChanges: CutoverApprovedChange[] = [];
    for (const point of collectCustomerTariffCutoverCheckpoints()) {
      const continuous = continuousInputTariffSelector(point.scenario.selector);
      const cell = indexed.get(key(point.scenario.selector)) ?? (continuous ? indexed.get(key(continuous)) : undefined);
      assert.ok(cell, point.key);
      if (point.currentStatus === 'unavailable') {
        await assert.rejects(computeCanonicalBillingSnapshot(point.scenario.context, { pricingPolicy: { loadOverrides: async () => policy },
          loadCustomerTariffState: async () => ({ ...active, databaseCells: [cell] }) }), /LAS.*cost|LAS.*tariff/i);
        checkpoints.push({ key: point.key, beforeCents: (await quoteLegacy(point.scenario)).totalCents,
          customerCents: null, currency: 'USD', status: 'unavailable' });
        continue;
      }
      const snapshot = await computeCanonicalBillingSnapshot(point.scenario.context, { pricingPolicy: { loadOverrides: async () => policy },
        loadCustomerTariffState: async () => ({ ...active, databaseCells: [cell] }) });
      const beforeCents = point.kind === 'local_workflow' || point.kind === 'new_offer' ? null : (await quoteLegacy(point.scenario)).totalCents;
      checkpoints.push({ key: point.key,beforeCents,customerCents: snapshot.totalCents,currency: snapshot.currency });
      if (beforeCents !== null && beforeCents !== snapshot.totalCents) approvedChanges.push({ key: point.key,beforeCents,customerCents: snapshot.totalCents,
        reason: ['gpt-image-2-5-flare','gpt-image-2-5-sunburst'].includes(point.scenario.modelId) ? 'gpt_reference_floor'
          : point.scenario.modelId === 'seedance-2-5' && point.scenario.selector.mode === 'v2v' ? 'seedance_las_tariff' : 'seedance_proportional' });
    }
    const body = { schemaVersion: 1 as const, evidenceKind: 'isolated_operation_rehearsal' as const, activationReady: false as const,
      capturedAt: new Date().toISOString(), bindings, deployedSource: { codeRevision: bindings.codeRevision,deploymentId: 'fixture' },
      cells: cells.map(({ id,selector,price,currency }) => ({ id,selector,price,currency })),checkpoints,approvedChanges,
      approvedSeedanceLasPolicy: 'reviewed_2_5x_las_list' as const };
    const release = { ...body,fingerprint: cutoverDigest(body) };
    t.diagnostic(`All ${expectedCheckedQuotes} current-registry checkpoint amounts prepared.`);
    const cutover = <T>(work: Parameters<typeof withDbTransaction<T>>[0]) => withPricingCutoverTransaction({ DATABASE_URL: db.databaseUrl },'rehearsal',e => work(e,undefined as never));
    const run = (candidate = release, fingerprint = candidate.fingerprint) => cutover(e => activateInitialCustomerTariffGrid(e,
      { release: candidate,fingerprint,target,actorId: actor,mode: 'rehearsal' }));
    await assert.rejects(run(release,'stale'), /stale/i);
    const altered = structuredClone(release);
    altered.cells[0].price = { kind: 'fixed',customerCents: 1 };
    await assert.rejects(run(altered), /integrity/i);
    const wrongQuote = structuredClone(release);
    const pika = wrongQuote.checkpoints.find(row => row.key.startsWith('ordinary:engineId=pika-text-to-video'))!;
    pika.customerCents++;
    wrongQuote.approvedChanges.push({ key: pika.key,beforeCents: pika.beforeCents!,customerCents: pika.customerCents,reason: 'seedance_proportional' });
    const { fingerprint: _wrong, ...wrongBody } = wrongQuote;
    wrongQuote.fingerprint = cutoverDigest(wrongBody);
    await assert.rejects(run(wrongQuote), /outside.*policy/i);
    await db.pool.query("UPDATE app_billing_products SET unit_price_cents=9");
    await assert.rejects(run(), /commercial.*changed/i);
    await db.pool.query("UPDATE app_billing_products SET unit_price_cents=8");
    const readerMismatch = structuredClone(release);
    const pikaCell = readerMismatch.cells.find(row => row.selector.engineId === 'pika-text-to-video')!;
    assert.equal(pikaCell.price.kind,'fixed');
    if (pikaCell.price.kind !== 'fixed') throw new Error('Fixture Pika must be fixed');
    pikaCell.price.customerCents++;
    const { fingerprint: _reader, ...readerBody } = readerMismatch;
    readerMismatch.fingerprint = cutoverDigest(readerBody);
    await assert.rejects(run(readerMismatch), /canonical.*quote.*changed/i);
    assert.equal((await db.pool.query('SELECT count(*)::int AS n FROM app_customer_tariff_cells')).rows[0].n,0);
    await assert.rejects(cutover(async e => { await activateInitialCustomerTariffGrid(e,{ release,fingerprint: release.fingerprint,target,actorId: actor,mode: 'rehearsal' });
      throw new Error('FAIL_AFTER_FULL_ACTIVATION'); }), /FAIL_AFTER_FULL_ACTIVATION/);
    assert.deepEqual((await db.pool.query('SELECT revision,active FROM app_customer_tariff_state')).rows,[{ revision: '0',active: false }]);
    assert.equal((await db.pool.query('SELECT count(*)::int AS n FROM app_customer_tariff_cutover_events')).rows[0].n,0);
    let tariffReads = 0;
    const started = performance.now();
    const applied = await cutover(async executor => {
      const query = executor.query.bind(executor);
      executor.query = (sql, params) => {
        if (/FROM app_customer_tariff_(state|cells|cell_versions)\b/.test(sql)) tariffReads++;
        return query(sql, params);
      };
      return activateInitialCustomerTariffGrid(executor, { release, fingerprint: release.fingerprint, target, actorId: actor, mode: 'rehearsal' });
    });
    assert.ok(tariffReads <= 8, `Full canonical acceptance made ${tariffReads} tariff SQL reads`);
    t.diagnostic(`${expectedCheckedQuotes}-checkpoint acceptance: ${tariffReads} tariff SQL reads; ${Math.round(performance.now() - started)} ms.`);
    assert.equal(applied.revision,1);
    assert.equal(applied.checkedQuotes,expectedCheckedQuotes);
    assert.equal(applied.candidateCells,expectedCandidateCells);
    assert.equal(applied.archivedLegacyCells,162);
    assert.equal(applied.candidateCells + applied.archivedLegacyCells,14991 + maxCells + lumaModifyExtraCells + additiveCells);
    assert.equal(applied.unavailableQuotes,486);
    t.diagnostic('Actual reader activation accepted before commit.');
    await assert.rejects(run(), /initial.*empty|revision/i);
    await assert.rejects(db.pool.query('DELETE FROM app_customer_tariff_cutover_events'), /immutable/i);
    await db.pool.query('UPDATE app_customer_tariff_state SET revision=2');
    const rollback = () => cutover(e => rollbackInitialCustomerTariffGrid(e,{ eventId: applied.eventId,
      fingerprint: release.fingerprint,target,actorId: actor,mode: 'rehearsal' }));
    await assert.rejects(rollback(), /edited|revision/i);
    await db.pool.query('UPDATE app_customer_tariff_state SET revision=1');
    assert.equal((await rollback()).revision,2);
    assert.deepEqual((await db.pool.query('SELECT revision,active FROM app_customer_tariff_state')).rows,[{ revision: '2',active: false }]);
    assert.equal((await db.pool.query('SELECT count(*)::int AS n FROM app_customer_tariff_cells')).rows[0].n,expectedCandidateCells);
    const preserved = (await db.pool.query("SELECT certificate FROM app_customer_tariff_cutover_events WHERE operation='activate'")).rows[0].certificate;
    assert.deepEqual(preserved.cells, release.cells);
    assert.equal(preserved.checkpoints.length,expectedCheckedQuotes);
    assert.equal((await db.pool.query('SELECT count(*)::int AS n FROM app_customer_tariff_cutover_events')).rows[0].n,2);
    assert.deepEqual((await db.pool.query('SELECT snapshot FROM historical_paid_snapshots')).rows,[{ snapshot: { totalCents: 13,rule: 'old' } }]);
    assert.equal((await db.pool.query('SELECT unit_price_cents FROM app_billing_products')).rows[0].unit_price_cents,8);
    await assert.rejects(rollback(), /edited|revision/i);
  } finally {
    await db.cleanup();
    Object.assign(ENV,routes);
    for (const [name,value] of Object.entries(previous)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; }
  }
}));
