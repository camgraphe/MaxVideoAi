import { klingV45PresetInputs } from './helpers/kling-v4-5-preview-launch-presets';
import { seedance26PresetInputs, seedance26PricingIds } from './helpers/seedance-26-launch-presets';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { PoolClient, QueryResult } from 'pg';
import { NextRequest } from 'next/server';
import { POST as publicQuote } from '../frontend/app/api/pricing/quote/route';

import { getBaseEngineIncludingHidden, getBaseEnginesByCategory } from '../frontend/src/lib/engines';
import { computeMarketingPricePoints } from '../frontend/src/lib/pricing-marketing';
import { computeConfiguredPreflight } from '../frontend/src/server/engines';
import { getDb } from '../frontend/src/lib/db';
import type { PublicModelQuoteInput } from '../frontend/lib/pricing-public-model-contract';
import { buildCurrentPricingHubData as buildHub } from '../frontend/app/(localized)/[locale]/(marketing)/pricing/_lib/currentPricingHubData';
import { createScopedPublicModelQuoter, quotePublicModelScenario, resolvePublicModelScenario } from '../frontend/server/pricing/quote-public-model-scenario';
import { confirmCustomerTariffChange, loadCustomerTariffScenarioDetail, previewCustomerTariffChange } from '../frontend/server/pricing-admin/customer-tariff-service';
import { startDisposablePostgres, type DisposablePostgres } from './helpers/disposable-postgres';

type Counts = Record<'policy' | 'begin' | 'state' | 'selected' | 'commit' | 'rollback' | 'other', number>;
type Observation = {
  counts: Counts;
  reset(): void;
  before?: (category: keyof Counts, ordinal: number) => void | Promise<void>;
  after?: (category: keyof Counts, ordinal: number) => void | Promise<void>;
};
// This fixture isolates tariff SQL; availability is covered by the catalog contracts.
const buildCurrentPricingHubData = (...args: Parameters<typeof buildHub>) =>
  buildHub(args[0], args[1], args[2], async () => getBaseEnginesByCategory('all'));

const freshCounts = (): Counts => ({ policy: 0, begin: 0, state: 0, selected: 0, commit: 0, rollback: 0, other: 0 });
const unavailableOther = {
  audio: async () => { throw new Error('Audio is outside the model SQL fixture'); },
  product: async () => { throw new Error('Products are outside the model SQL fixture'); },
};

const miniInput = { modelId: 'seedance-2-0-mini', mode: 't2v', durationSec: 5, resolution: '720p' };
const flux3MaxInputs: PublicModelQuoteInput[] = [
  { modelId: 'flux-3-max', mode: 't2v', durationSec: 10, resolution: '720p', audio: false },
  { modelId: 'flux-3-max', mode: 't2v', durationSec: 5, resolution: '720p', audio: false },
  { modelId: 'flux-3-max', mode: 't2v', durationSec: 8, resolution: '1080p', audio: false },
  { modelId: 'flux-3-max', mode: 't2v', durationSec: 10, resolution: '1080p', audio: false },
  { modelId: 'flux-3-max', mode: 't2v', durationSec: 10, resolution: '1080p', audio: true },
];
// Native fixed-price image rows add the standard 1K and high-quality 4K reads.
// They must retain their individual tariff transactions like the existing models.
const nano21Inputs: PublicModelQuoteInput[] = [
  { modelId: 'nano-banana-2-1', mode: 't2i', durationSec: 1, resolution: '1k', quantity: 1 },
  { modelId: 'nano-banana-2-1', mode: 't2i', durationSec: 1, resolution: '4k', quantity: 1 },
];
const nano3Inputs: PublicModelQuoteInput[] = [
  { modelId: 'nano-banana-3', mode: 't2i', durationSec: 1, resolution: '1k', quantity: 1 },
  { modelId: 'nano-banana-3', mode: 't2i', durationSec: 1, resolution: '4k', quantity: 1 },
];
const klingLaunchInputs: PublicModelQuoteInput[] = [
  { modelId: 'kling-v4', mode: 't2v', durationSec: 10, resolution: '4k' },
  { modelId: 'kling-image-v4', mode: 't2i', durationSec: 1, resolution: '2K', quantity: 1 },
  { modelId: 'kling-image-v4', mode: 't2i', durationSec: 1, resolution: '8K', quantity: 1 },
];
const happyWanPresetInputs: PublicModelQuoteInput[] = ['happywan', 'happywan-prime'].flatMap(modelId =>
  ([[10, '720p', false], [5, '720p', false], [8, '1080p', false], [10, '1080p', false], [10, '1080p', true]] as const)
    .map(([durationSec, resolution, audio]) => ({ modelId, mode: 't2v', durationSec, resolution, audio })),
);
const magiPresetInputs: PublicModelQuoteInput[] = ([[10, false], [8, false], [10, true]] as const)
  .map(([durationSec, audio]) => ({ modelId: 'magi-2', mode: 't2v', durationSec, resolution: '1080p', audio }));
// Every new launch preset adds one attempt and its own tariff transaction.
const launchPresetCount = nano3Inputs.length + klingLaunchInputs.length + happyWanPresetInputs.length + magiPresetInputs.length + seedance26PresetInputs.length + klingV45PresetInputs.length;
const modelQuoteAttempts = 153 + launchPresetCount;
// The two existing H3 base presets now reach their zero-extra-reference tariff.
const h3BaseResolutions = ['768P', '4K'];
const tariffTransactions = 147 + launchPresetCount + h3BaseResolutions.length;
const actor = '11111111-1111-4111-8111-111111111111';
const miniAmount = (data: Awaited<ReturnType<typeof buildCurrentPricingHubData>>) =>
  data.video.rows.find(row => row.id === miniInput.modelId)!.quotes['5s-720p'].amountCents;

async function fixture(run: (database: DisposablePostgres, observe: Observation) => Promise<void>) {
  const database = await startDisposablePostgres('pricing-hub-policy');
  const previous = { DATABASE_URL: process.env.DATABASE_URL, NODE_ENV: process.env.NODE_ENV,
    PRICING_SANDBOX: process.env.PRICING_SANDBOX };
  Object.assign(process.env, { DATABASE_URL: database.databaseUrl, NODE_ENV: 'development', PRICING_SANDBOX: '1' });
  try {
    await database.pool.query(`CREATE TABLE app_pricing_rules (
      id TEXT PRIMARY KEY, engine_id TEXT, resolution TEXT, mode TEXT, margin_percent NUMERIC,
      margin_flat_cents INTEGER, surcharge_audio_percent NUMERIC, surcharge_upscale_percent NUMERIC,
      currency TEXT, compatibility_profile TEXT, vendor_account_id TEXT, effective_from TIMESTAMPTZ,
      updated_at TIMESTAMPTZ, updated_by UUID);
      INSERT INTO app_pricing_rules (id, margin_percent, margin_flat_cents, surcharge_audio_percent,
        surcharge_upscale_percent, currency) VALUES ('default', 0.3, 0, 0.2, 0.5, 'USD');`);
    for (const name of ['27_pricing_admin_cockpit.sql', '54_customer_tariff_cells.sql', '55_customer_tariff_versions.sql']) {
      await database.pool.query(readFileSync(`neon/migrations/${name}`, 'utf8'));
    }
    const observe: Observation = { counts: freshCounts(), reset() { this.counts = freshCounts(); } };
    getDb().on('connect', (client: PoolClient) => {
      const original = client.query.bind(client) as (...args: unknown[]) => Promise<QueryResult>;
      client.query = (async (...args: unknown[]) => {
        const command = args[0];
        const sql = typeof command === 'string' ? command : (command as { text?: string })?.text ?? '';
        const category = /^BEGIN/.test(sql) ? 'begin' : /^COMMIT/.test(sql) ? 'commit'
          : /^ROLLBACK/.test(sql) ? 'rollback' : sql.includes('app_pricing_rules') ? 'policy'
          : sql.includes('app_customer_tariff_cells') ? 'selected'
          : sql.includes('app_customer_tariff_state') ? 'state' : 'other';
        const ordinal = ++observe.counts[category];
        await observe.before?.(category, ordinal);
        const result = await original(...args);
        await observe.after?.(category, ordinal);
        return result;
      }) as typeof client.query;
    });
    await run(database, observe);
  } finally {
    await getDb().end().catch(() => undefined);
    await database.cleanup();
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
}

test('default Pricing shares one successful policy read while preserving every individual tariff transaction', async () => {
  await fixture(async (_database, observe) => {
    for (const locale of ['en', 'fr', 'es'] as const) {
      observe.reset();
      let attempts = 0;
      const maxInputs: PublicModelQuoteInput[] = [];
      const nativeInputs: PublicModelQuoteInput[] = [];
      const nano3QuoteInputs: PublicModelQuoteInput[] = [];
      const launchInputs: PublicModelQuoteInput[] = [];
      const klingInputs: PublicModelQuoteInput[] = [];
      const seedance26Inputs: PublicModelQuoteInput[] = [];
      const magiInputs: PublicModelQuoteInput[] = [];
      const klingV45Inputs: PublicModelQuoteInput[] = [];
      const happyWanInputs: PublicModelQuoteInput[] = [];
      const h3Inputs: PublicModelQuoteInput[] = [];
      const baseline = await buildCurrentPricingHubData(locale, async input => {
        attempts++;
        if (input.modelId === 'minimax-h3') h3Inputs.push(input);
        if (input.modelId === 'flux-3-max') maxInputs.push(input);
        if (seedance26PricingIds.includes(input.modelId)) seedance26Inputs.push(input);
        if (input.modelId === 'magi-2') magiInputs.push(input);
        if (input.modelId === 'kling-v4-5-preview') klingV45Inputs.push(input);
        if (input.modelId === 'happywan' || input.modelId === 'happywan-prime') happyWanInputs.push(input);
        if (input.modelId === 'nano-banana-2-1') nativeInputs.push(input);
        if (input.modelId === 'nano-banana-3') nano3QuoteInputs.push(input);
        if (input.modelId === 'kling-image-v4' || (input.modelId === 'kling-v4' && input.resolution === '4k')) {
          klingInputs.push(input);
        }
        if (['kling-v4-flash', 'gpt-image-2-6-flare', 'gpt-image-2-6-sunburst', 'seedance-2-5-flash', 'seedream-5-5', 'seedream-5-0-flash'].includes(input.modelId)) {
          launchInputs.push(input);
        }
        return quotePublicModelScenario(input);
      }, unavailableOther);
      assert.deepEqual(maxInputs, flux3MaxInputs);
      assert.deepEqual(nativeInputs, nano21Inputs);
      assert.deepEqual(nano3QuoteInputs, nano3Inputs);
      assert.deepEqual(nano3QuoteInputs.map(input => resolvePublicModelScenario(input)?.id), [
        'engineId=nano-banana-3|mode=t2i|resolution=1K|durationSec=1',
        'engineId=nano-banana-3|mode=t2i|resolution=4K|durationSec=1',
      ]);
      assert.deepEqual(klingInputs, klingLaunchInputs);
      assert.deepEqual(seedance26Inputs, seedance26PresetInputs);
      assert.deepEqual(seedance26Inputs.map(input => resolvePublicModelScenario(input)?.selector), seedance26PresetInputs.map(input => ({
        engineId: input.modelId, mode: 't2v', resolution: input.resolution, durationSec: String(input.durationSec),
        aspectRatio: '16:9', billingInputType: 'no_video_input',
      })));
      assert.deepEqual(klingV45Inputs, klingV45PresetInputs);
      assert.deepEqual(klingV45Inputs.map(input => resolvePublicModelScenario(input)?.selector), klingV45PresetInputs.map(input => ({
        engineId: input.modelId, mode: 't2v', resolution: input.resolution, durationSec: String(input.durationSec),
      })));
      assert.deepEqual(magiInputs, magiPresetInputs);
      assert.deepEqual(magiInputs.map(input => resolvePublicModelScenario(input)?.selector), magiPresetInputs.map(input => ({
        engineId: input.modelId, mode: 't2v', resolution: input.resolution, durationSec: String(input.durationSec),
      })));
      assert.deepEqual(happyWanInputs, happyWanPresetInputs);
      assert.deepEqual(happyWanInputs.map(input => resolvePublicModelScenario(input)?.selector), happyWanPresetInputs.map(input => ({
        engineId: input.modelId, mode: 't2v', resolution: input.resolution, durationSec: String(input.durationSec),
      })));
      assert.deepEqual(h3Inputs.map(input => resolvePublicModelScenario(input)?.selector), h3BaseResolutions.map(resolution => ({
        engineId: 'minimax-h3', mode: 't2v', durationSec: '10', resolution, referenceImageCount: '0',
      })));
      assert.ok(klingInputs.every(input => resolvePublicModelScenario(input)), 'all three Kling inputs reach canonical pricing');
      for (const modelId of ['kling-v4-flash', 'gpt-image-2-6-flare', 'gpt-image-2-6-sunburst', 'seedance-2-5-flash', 'seedream-5-5', 'seedream-5-0-flash']) {
        const inputs = launchInputs.filter(input => input.modelId === modelId);
        assert.equal(inputs.length, 2, `${modelId} adds exactly two native quote transactions`);
        assert.ok(inputs.every(input => resolvePublicModelScenario(input)), 'every launch input has a canonical scenario');
      }
      assert.deepEqual(nativeInputs.map(input => resolvePublicModelScenario(input)?.id), [
        'engineId=nano-banana-2-1|mode=t2i|resolution=1K|durationSec=1',
        'engineId=nano-banana-2-1|mode=t2i|resolution=4K|durationSec=1',
      ]);
      assert.deepEqual(maxInputs.map(input => resolvePublicModelScenario(input)?.id), [
        'engineId=flux-3-max|mode=t2v|resolution=720p|durationSec=10',
        'engineId=flux-3-max|mode=t2v|resolution=720p|durationSec=5',
        'engineId=flux-3-max|mode=t2v|resolution=1080p|durationSec=8',
        'engineId=flux-3-max|mode=t2v|resolution=1080p|durationSec=10',
        'engineId=flux-3-max|mode=t2v|resolution=1080p|durationSec=10',
      ]);
      // Five Max inputs add five independent transactions, even when audio shares a tariff selector.
      // The two Nano21 reads and twelve launch reads keep independent transactions.
      // Pika retirement removes three current quotes; all remaining transactions stay independent.
      assert.ok(!baseline.video.rows.some(row => row.id === 'pika-text-to-video'));
      assert.equal(attempts, modelQuoteAttempts);
      assert.deepEqual(observe.counts, { policy: tariffTransactions, begin: tariffTransactions, state: tariffTransactions, selected: tariffTransactions,
        commit: tariffTransactions, rollback: 0, other: 0 });
      observe.reset();
      const current = await buildCurrentPricingHubData(locale, undefined, unavailableOther);
      assert.deepEqual(current, baseline, 'complete localized hub output must preserve stable canonical prices and fallbacks');
      assert.deepEqual(observe.counts, { policy: 1, begin: tariffTransactions, state: tariffTransactions, selected: tariffTransactions,
        commit: tariffTransactions, rollback: 0, other: 0 });
    }
  });
});

test('custom public quote injection performs no default policy I/O and retains all model, audio and product attempts', async () => {
  await fixture(async (_database, observe) => {
    let models = 0;
    let audio = 0;
    let products = 0;
    const data = await buildCurrentPricingHubData('en', async () => {
      models++;
      return { status: 'exact', amountCents: 333, currency: 'USD', revision: 'injected', scenarioLabel: 'Injected' };
    }, {
      audio: async () => { audio++; return { totalCents: 444, currency: 'USD' }; },
      product: async () => { products++; return { totalCents: 555, currency: 'USD' }; },
    });
    assert.deepEqual({ models, audio, products }, { models: modelQuoteAttempts, audio: 12, products: 12 });
    assert.deepEqual(observe.counts, freshCounts(), 'an injected reader must remain entirely in control');
    assert.equal(miniAmount(data), 333);
  });
});

test('active and missing tariff cells preserve complete EN/FR/ES hub output and the same selected transactions', async () => {
  await fixture(async (database, observe) => {
    const scenario = resolvePublicModelScenario(miniInput)!;
    const create = { operation: 'create' as const, scenarioId: scenario.id, customerCents: 37 };
    await confirmCustomerTariffChange(create, (await previewCustomerTariffChange(create)).fingerprint, actor, () => {});
    await database.pool.query('UPDATE app_customer_tariff_state SET active = TRUE');
    for (const hasCell of [true, false]) {
      if (!hasCell) await database.pool.query('DELETE FROM app_customer_tariff_cells');
      for (const locale of ['en', 'fr', 'es'] as const) {
        observe.reset();
        const baseline = await buildCurrentPricingHubData(locale, quotePublicModelScenario, unavailableOther);
        assert.deepEqual(observe.counts, { policy: tariffTransactions, begin: tariffTransactions, state: tariffTransactions, selected: tariffTransactions,
          commit: tariffTransactions, rollback: 0, other: 0 });
        observe.reset();
        const current = await buildCurrentPricingHubData(locale, undefined, unavailableOther);
        assert.deepEqual(current, baseline);
        assert.equal(miniAmount(current), hasCell ? 37 : undefined, 'missing active cells must not fall back to legacy prices');
        assert.deepEqual(observe.counts, { policy: 1, begin: tariffTransactions, state: tariffTransactions, selected: tariffTransactions,
          commit: tariffTransactions, rollback: 0, other: 0 });
      }
    }
  });
});

test('Kling 4.5 HTTP prices follow active per-mode tariffs and expose no draft conversion controls', async () => {
  await fixture(async (database, observe) => {
    const modelId = 'kling-v4-5-preview';
    const settings = { modelId, mode: 'i2v', resolution: '1080p', durationSec: 10 };
    const request = async (input: Record<string, unknown>) => {
      const response = await publicQuote(new NextRequest('http://localhost/api/pricing/quote', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
      }));
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      return response.json();
    };
    assert.deepEqual(await request(settings), { status: 'unavailable' });
    await database.pool.query('UPDATE app_customer_tariff_state SET active = TRUE');
    observe.reset();
    for (const invalid of [{ durationSec: 2 }, { durationSec: 46 }, { durationSec: 5.1 }, { resolution: '720p' },
      { resolution: undefined }, { mode: undefined }, { durationSec: undefined }, { audio: false }, { aspectRatio: '16:9' },
      { draftId: 'draft' }, { draft_id: 'draft' }, { draftJobId: 'draft' }, { workflowStep: 'final' }, { operation: 'finalize' }]) {
      assert.deepEqual(await request({ ...settings, ...invalid }), { status: 'unavailable' });
    }
    assert.deepEqual(observe.counts, freshCounts(), 'unsupported settings reach neither policy nor tariff storage');
    const before = await request(settings);
    assert.equal(before.amountCents, 369);
    assert.equal((await request({ ...settings, durationSec: 3, resolution: '480p' })).amountCents, 30);
    assert.equal((await request({ ...settings, durationSec: 45, referenceImageCount: 2 })).amountCents, 1661);
    const engine = getBaseEngineIncludingHidden(modelId)!;
    const estimate = (mode: 't2v' | 'i2v', resolution: '480p' | '1080p') =>
      computeConfiguredPreflight({ engine: modelId, mode, resolution, durationSec: 10 },
        { resolvedEngine: engine, bootstrap: false });
    assert.equal((await estimate('t2v', '480p')).total, 99);
    assert.equal((await estimate('i2v', '1080p')).total, before.amountCents);
    const points = await computeMarketingPricePoints(engine, { requireCurrentPolicy: true });
    assert.deepEqual(points.map(point => [point.resolution, point.cents]), [['480p', 9.9], ['1080p', 36.9]]);
    const detail = await loadCustomerTariffScenarioDetail(modelId, { mode: 'i2v', resolution: '1080p', durationSec: '10' });
    assert.equal(detail.currentCents, 369);
    assert.equal(detail.supplierComparison.supplierList.status, 'published_list_estimate');
    assert.equal(detail.supplierComparison.supplierList.amountUsd, 2.46);
    const change = { operation: 'create' as const, scenarioId: detail.scenarioId, customerCents: 375 };
    const preview = await previewCustomerTariffChange(change);
    assert.equal(preview.previousCell?.source, 'versioned');
    await confirmCustomerTariffChange(change, preview.fingerprint, actor, () => {});
    const after = await request({ ...settings, referenceImageCount: 2 });
    assert.equal(after.amountCents, 375);
    assert.equal((await estimate('i2v', '1080p')).total, after.amountCents);
    assert.notEqual(after.revision, before.revision);
    assert.equal((await request({ ...settings, mode: 't2v' })).amountCents, 369);
    assert.equal((await request({ ...settings, resolution: '480p' })).amountCents, 99);
  });
});

test('an unavailable policy remains unavailable across the whole hub and a fresh render recovers', async () => {
  await fixture(async (database, observe) => {
    for (const locale of ['en', 'fr', 'es'] as const) {
      const healthy = await buildCurrentPricingHubData(locale, undefined, unavailableOther);
      await database.pool.query('ALTER TABLE app_pricing_rules RENAME TO fixture_saved_pricing_rules');
      observe.reset();
      const baseline = await buildCurrentPricingHubData(locale, quotePublicModelScenario, unavailableOther);
      assert.equal(observe.counts.policy, tariffTransactions);
      assert.equal(observe.counts.begin, 0);
      observe.reset();
      const current = await buildCurrentPricingHubData(locale, undefined, unavailableOther);
      assert.deepEqual(current, baseline, 'a failed policy read cannot turn versioned amounts into current prices');
      assert.ok(observe.counts.policy > 1 && observe.counts.policy <= tariffTransactions, 'unavailable loads must remain retryable in this render');
      assert.equal(observe.counts.begin, 0);
      await database.pool.query('ALTER TABLE fixture_saved_pricing_rules RENAME TO app_pricing_rules');
      observe.reset();
      assert.deepEqual(await buildCurrentPricingHubData(locale, undefined, unavailableOther), healthy);
      assert.equal(observe.counts.policy, 1);
      assert.equal(observe.counts.commit, tariffTransactions);
    }
  });
});

test('a rejected default policy read can recover during the same hub without poisoning the next render', async () => {
  await fixture(async (_database, observe) => {
    const healthy = await buildCurrentPricingHubData('en', undefined, unavailableOther);
    observe.reset();
    observe.before = (category, ordinal) => {
      if (category === 'policy' && ordinal === 1) throw new Error('Transient policy query rejection');
    };
    const recovering = await buildCurrentPricingHubData('en', undefined, unavailableOther);
    assert.equal(observe.counts.policy, 2);
    assert.ok(observe.counts.commit > 0 && observe.counts.commit < tariffTransactions, 'affected quotes stay unavailable; later admitted inputs recover');
    assert.notDeepEqual(recovering, healthy);
    observe.before = undefined;
    observe.reset();
    assert.deepEqual(await buildCurrentPricingHubData('en', undefined, unavailableOther), healthy);
    assert.equal(observe.counts.policy, 1);
    assert.equal(observe.counts.commit, tariffTransactions);
  });
});

test('overlapping default hubs keep their captured policies isolated and the next hub sees persisted policy updates', async () => {
  await fixture(async (database, observe) => {
    const baseline = await buildCurrentPricingHubData('en', undefined, unavailableOther);
    assert.equal(miniAmount(baseline), 95);
    observe.reset();
    let release!: () => void;
    let captured!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    const firstRead = new Promise<void>(resolve => { captured = resolve; });
    observe.after = (category, ordinal) => {
      if (category === 'policy' && ordinal === 1) { captured(); return held; }
    };
    const first = buildCurrentPricingHubData('en', undefined, unavailableOther);
    try {
      await firstRead;
      await database.pool.query("UPDATE app_pricing_rules SET margin_percent = 0.8 WHERE id = 'default'");
      const second = await buildCurrentPricingHubData('en', undefined, unavailableOther);
      assert.equal(miniAmount(second), 131);
      release();
      assert.deepEqual(await first, baseline, 'the first hub must retain the complete successful result captured before the update');
      assert.deepEqual(observe.counts, { policy: 2, begin: 2 * tariffTransactions, state: 2 * tariffTransactions, selected: 2 * tariffTransactions,
        commit: 2 * tariffTransactions, rollback: 0, other: 0 });
      observe.after = undefined;
      observe.reset();
      assert.deepEqual(await buildCurrentPricingHubData('en', undefined, unavailableOther), second);
      assert.equal(observe.counts.policy, 1);
    } finally {
      release();
      await first;
    }
  });
});

test('a captured policy does not capture tariff state: later quotes see a confirmed admin tariff update', async () => {
  await fixture(async (database, observe) => {
    const scenario = resolvePublicModelScenario(miniInput)!;
    const create = { operation: 'create' as const, scenarioId: scenario.id, customerCents: 37 };
    await confirmCustomerTariffChange(create, (await previewCustomerTariffChange(create)).fingerprint, actor, () => {});
    await database.pool.query('UPDATE app_customer_tariff_state SET active = TRUE');
    observe.reset();
    const quote = createScopedPublicModelQuoter();
    const before = await quote(miniInput);
    assert.equal(before.status, 'exact');
    if (before.status === 'exact') assert.equal(before.amountCents, 37);
    assert.equal(observe.counts.policy, 1);
    const update = { operation: 'update' as const, scenarioId: scenario.id, customerCents: 41 };
    const refreshes: string[] = [];
    await confirmCustomerTariffChange(update, (await previewCustomerTariffChange(update)).fingerprint, actor,
      id => refreshes.push(id));
    assert.deepEqual(refreshes, [miniInput.modelId]);
    observe.reset();
    const after = await quote(miniInput);
    assert.equal(after.status, 'exact');
    if (before.status === 'exact' && after.status === 'exact') {
      assert.equal(after.amountCents, 41);
      assert.notEqual(after.revision, before.revision);
    }
    assert.deepEqual(observe.counts, { policy: 0, begin: 1, state: 1, selected: 1,
      commit: 1, rollback: 0, other: 0 });
  });
});

test('tariff read failures retain independent rollback and truthful complete hub fallbacks, with fresh-render recovery', async () => {
  await fixture(async (_database, observe) => {
    for (const locale of ['en', 'fr', 'es'] as const) {
      const healthy = await buildCurrentPricingHubData(locale, undefined, unavailableOther);
      observe.before = category => { if (category === 'state') throw new Error('Tariff state unavailable'); };
      observe.reset();
      const baseline = await buildCurrentPricingHubData(locale, quotePublicModelScenario, unavailableOther);
      assert.deepEqual(observe.counts, { policy: tariffTransactions, begin: tariffTransactions, state: tariffTransactions, selected: 0,
        commit: 0, rollback: tariffTransactions, other: 0 });
      observe.reset();
      const current = await buildCurrentPricingHubData(locale, undefined, unavailableOther);
      assert.deepEqual(current, baseline);
      assert.notDeepEqual(current, healthy);
      assert.deepEqual(observe.counts, { policy: 1, begin: tariffTransactions, state: tariffTransactions, selected: 0,
        commit: 0, rollback: tariffTransactions, other: 0 });
      observe.before = undefined;
      observe.reset();
      assert.deepEqual(await buildCurrentPricingHubData(locale, undefined, unavailableOther), healthy);
      assert.equal(observe.counts.policy, 1);
      assert.equal(observe.counts.commit, tariffTransactions);
    }
  });
});
