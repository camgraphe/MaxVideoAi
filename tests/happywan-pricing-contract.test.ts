import { computeCanonicalBillingSnapshot } from '../frontend/server/pricing/quote-billing';
import { happyWanCustomerTariffs } from '../frontend/config/happywan-customer-tariffs';
import { collectSellableManualTariffCoverage } from '../frontend/lib/pricing-audit/manual-tariff-coverage';
import { resolveHappyWanTariffScenarioId } from '../frontend/lib/pricing-audit/happywan-tariff-scenario';
import { chooseCustomerTariffScenario } from '../frontend/server/pricing-admin/customer-tariff-service';
import { resolveCustomerTariffQuote } from '../frontend/server/pricing/resolve-customer-tariff';
import test from 'node:test';
import assert from 'node:assert/strict';

import { getFalEngineById } from '../frontend/src/config/falEngines';
import { buildBillingPricingFacts } from '../frontend/src/lib/pricing-billing-facts';
import type { PricingContext } from '../frontend/src/lib/pricing-context';
import { buildPublicPricingFacts } from '../frontend/src/lib/pricing-public-facts';
import { buildManualTariffScenario } from '../frontend/src/lib/pricing-manual-scenario';
import { resolvePublicModelScenario } from '../frontend/server/pricing/quote-public-model-scenario';

function context(engineId: string, input: Omit<PricingContext, 'engine'>): PricingContext {
  const entry = getFalEngineById(engineId);
  assert.ok(entry, `missing engine ${engineId}`);
  return { ...input, engine: entry.engine };
}

test('HappyWan uses the same accurate output and input dollars for estimates and billing', () => {
  const standard = context('happywan', {
    mode: 'ref2v', resolution: '480p', durationSec: 45, hasVideoInput: true, inputVideoDurationSec: 45,
  });
  const prime = context('happywan-prime', {
    mode: 'v2v', resolution: '720p', durationSec: 3.25, hasVideoInput: true, inputVideoDurationSec: 6,
  });
  for (const [pricing, expected, base, addon] of [[standard, 450, 225, 225], [prime, 95.9, 45.5, 50.4]] as const) {
    const billing = buildBillingPricingFacts(pricing, pricing.engine.pricingDetails, 'USD');
    const publicQuote = buildPublicPricingFacts(pricing);
    assert.equal(billing.facts.vendorSubtotalExactCents, expected);
    assert.equal(publicQuote.facts.vendorSubtotalExactCents, expected);
    assert.equal(billing.base.seconds, pricing.durationSec);
    assert.equal(billing.base.amountCents, base);
    assert.deepEqual(billing.addons, [{ type: 'input_video_duration', amountCents: addon }]);
    assert.equal(buildManualTariffScenario(pricing, billing.facts).quantities.input_video_seconds, pricing.inputVideoDurationSec);
  }
  assert.equal(buildPublicPricingFacts(context('happywan-prime', {
    mode: 't2v', durationSec: 2, resolution: '480p',
  })).facts.vendorSubtotalExactCents, 13.6);
});

test('HappyWan rejects missing or out-of-range video facts before a quote is built', () => {
  const base = { mode: 'ref2v', resolution: '720p', durationSec: 10 } as const;
  const cases: Array<Partial<PricingContext>> = [
    { mode: 'extend' },
    { mode: 'v2v', inputVideoDurationSec: 9 },
    { hasVideoInput: true },
    { inputVideoDurationSec: 1.99 },
    { inputVideoDurationSec: 45.01 },
    { inputVideoDurationSec: 2, hasVideoInput: false },
    { mode: 't2v', inputVideoDurationSec: 2 },
    { durationSec: 2.5 },
    { durationOption: 'auto' },
    { durationSec: 46 },
    { resolution: '4k' },
  ];
  for (const invalid of cases) {
    const pricing = context('happywan', { ...base, ...invalid });
    assert.throws(() => buildBillingPricingFacts(pricing, pricing.engine.pricingDetails, 'USD'), /HappyWan/);
  }
});

test('the public and admin scenario input preserves a fractional HappyWan edit and mixed reference seconds', () => {
  const edit = { modelId: 'happywan-prime', mode: 'v2v', resolution: '720p', durationSec: 3.25,
    inputVideoDurationSec: 6, referenceImageCount: 50, hasVideoInput: true };
  const scenario = resolvePublicModelScenario(edit);
  assert.ok(scenario);
  assert.equal(scenario.quantities.output_seconds, 3.25);
  assert.equal(scenario.quantities.input_video_seconds, 6);
  assert.equal(resolvePublicModelScenario({ ...edit, aspectRatio: '16:9' }), null);
  assert.equal(resolvePublicModelScenario({ ...edit, referenceImageCount: 51 }), null);
  assert.equal(resolvePublicModelScenario({ ...edit, inputVideoDurationSec: undefined }), null);
});


test('the active customer tariff covers both variants at every resolution and mode', () => {
  const cases = [
    { mode: 't2v', durationSec: 2 },
    { mode: 'i2v', durationSec: 45 },
    { mode: 'ref2v', durationSec: 5, inputVideoDurationSec: 0 },
    { mode: 'ref2v', durationSec: 45, inputVideoDurationSec: 45 },
    { mode: 'v2v', durationSec: 3.25, inputVideoDurationSec: 6 },
    { mode: 'extend', durationSec: 45, inputVideoDurationSec: 44.5 },
  ] as const;
  const state = { status: 'loaded' as const, active: true, revision: 1, versionedCells: happyWanCustomerTariffs, databaseCells: [] };
  assert.equal(new Set(happyWanCustomerTariffs.map(cell => cell.id)).size, 30);
  for (const engineId of ['happywan', 'happywan-prime']) {
    for (const resolution of ['480p', '720p', '1080p']) {
      for (const input of cases) {
        const pricing = context(engineId, { ...input, resolution });
        const billing = buildBillingPricingFacts(pricing, pricing.engine.pricingDetails, 'USD').facts;
        const quoted = resolveCustomerTariffQuote({ context: pricing, facts: billing, state, at: '2026-12-07T18:00:00Z' });
        assert.ok(quoted, `${engineId} ${input.mode} ${resolution}`);
        assert.equal(quoted.quote.customerTotalCents, Math.ceil(billing.vendorSubtotalExactCents * 1.6 - 1e-8));
      }
    }
  }
});

test('Pricing Admin can replay Edit with separate fractional source and combined input quantities', () => {
  const { scenarios } = collectSellableManualTariffCoverage({ modelId: 'happywan-prime', mode: 'v2v' });
  const result = chooseCustomerTariffScenario(scenarios, {
    mode: 'v2v', resolution: '720p', durationSec: '3.25', inputVideoDurationSec: '6.5',
  });
  assert.equal(result.scenario.quantities.output_seconds, 3.25);
  assert.equal(result.scenario.quantities.input_video_seconds, 6.5);
  assert.equal(resolveHappyWanTariffScenarioId(scenarios, result.scenario.id)?.id, result.scenario.id);
  assert.throws(() => chooseCustomerTariffScenario(scenarios, {
    mode: 'v2v', resolution: '720p', durationSec: '3.25', inputVideoDurationSec: '3',
  }), /HappyWan/);
});


test('HappyWan fails closed when the active customer tariff cannot be loaded', async () => {
  const pricing = context('happywan', { mode: 't2v', resolution: '480p', durationSec: 2 });
  await assert.rejects(computeCanonicalBillingSnapshot(pricing, {
    pricingPolicy: { loadOverrides: async () => ({ status: 'loaded', rules: [] }) },
    loadCustomerTariffState: async () => ({ status: 'loaded', active: false, revision: 1,
      versionedCells: happyWanCustomerTariffs, databaseCells: [] }),
  }), /active HappyWan customer tariff/);
});
