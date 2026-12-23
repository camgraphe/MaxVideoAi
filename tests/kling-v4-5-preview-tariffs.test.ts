import assert from 'node:assert/strict';
import test from 'node:test';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import { klingV45CustomerTariffs as cells } from '../frontend/config/kling-v4-5-preview-customer-tariffs';
import { buildEngineOption } from '../frontend/components/marketing/price-estimator/price-estimator-options';
import { buildCurrentVideoPricingData } from '../frontend/app/(localized)/[locale]/(marketing)/pricing/_lib/currentPricingHubData';
import { adminTariffCoverage, chooseCustomerTariffScenario } from '../frontend/server/pricing-admin/customer-tariff-service';
import { providerComparisonForTariffScenario } from '../frontend/server/pricing-admin/tariff-provider-comparison';
import { publishedSupplierEstimate } from '../frontend/server/pricing-admin/published-supplier-tariffs';
import { computeCanonicalBillingSnapshot } from '../frontend/server/pricing/quote-billing';
import { quotePublicModelScenario, resolvePublicModelScenario } from '../frontend/server/pricing/quote-public-model-scenario';
import { buildBillingPricingFacts } from '../frontend/src/lib/pricing-billing-facts';
import { buildPublicPricingFacts } from '../frontend/src/lib/pricing-public-facts';
import { quotePublicPricing } from '../frontend/src/lib/pricing-public-quote';
import { getPricingKernel } from '../frontend/src/lib/pricing-kernel';
import type { PricingContext } from '../frontend/src/lib/pricing-context';
import type { PublicModelQuoteInput } from '../frontend/lib/pricing-public-model-contract';

const modelId = 'kling-v4-5-preview';
const entry = getFalEngineById(modelId)!;
const engine = entry.engine;
const state = { status: 'loaded' as const, revision: 45, active: true, databaseCells: [], versionedCells: cells };
const pricingPolicy = { loadOverrides: async () => ({ status: 'loaded' as const, rules: [] }) };
const quote = (context: PricingContext) => computeCanonicalBillingSnapshot(context, {
  pricingPolicy, loadCustomerTariffState: async () => state,
});
const publicQuote = (input: PublicModelQuoteInput) => quotePublicModelScenario(input, scenario => quote(scenario.context));

test('all Kling 4.5 Preview tariffs use exact fal output costs and round the retail clip up once', async () => {
  const { scenarios, gaps } = adminTariffCoverage(modelId);
  assert.deepEqual(gaps, []);
  assert.equal(scenarios.length, 172);
  assert.equal(cells.length, 172);
  assert.equal(new Set(cells.map(cell => cell.id)).size, cells.length);
  for (const mode of ['t2v', 'i2v'] as const) {
    for (const [resolution, milliUsd] of [['480p', 66], ['1080p', 246]] as const) {
      for (let durationSec = 3; durationSec <= 45; durationSec++) {
        const selector = { engineId: modelId, mode, resolution, durationSec: String(durationSec) };
        const { scenario } = chooseCustomerTariffScenario(scenarios, selector);
        assert.deepEqual(scenario.selector, selector);
        const input = { modelId, mode, durationSec, resolution };
        assert.deepEqual(resolvePublicModelScenario(input)?.selector, selector);
        const supplier = durationSec * milliUsd;
        const expected = Math.ceil(supplier * 3 / 20);
        const facts = buildBillingPricingFacts(scenario.context, engine.pricingDetails, 'USD');
        assert.equal(facts.facts.vendorSubtotalExactCents, supplier / 10);
        assert.equal(buildPublicPricingFacts(scenario.context).facts.vendorSubtotalExactCents, supplier / 10);
        const snapshot = await quote(scenario.context);
        assert.equal(snapshot.totalCents, expected, scenario.id);
        assert.equal(snapshot.currency, 'USD');
        assert.equal(snapshot.vendorShareCents, Math.ceil(supplier / 10));
        assert.equal(snapshot.meta?.customerTariffRevision, 45);
        assert.equal(snapshot.meta?.providerCostListUsd, supplier / 1000);
        assert.equal(snapshot.meta?.effective_supplier_charge_verified, false);
        assert.equal(snapshot.meta?.pricingMode, 'manual_tariff');
        const cell = cells.find(candidate => candidate.id === snapshot.meta?.customerTariffCellId);
        assert.deepEqual(cell?.selector, selector);
        assert.deepEqual(cell?.price, { kind: 'fixed', customerCents: expected });
        const current = await publicQuote(input);
        assert.equal(current.status, 'exact');
        if (current.status === 'exact') assert.equal(current.amountCents, expected);
      }
    }
  }
});

test('one frame, two frames and included sound retain the same image-to-video tariff', async () => {
  for (const [durationSec, low, full] of [[3, 30, 111], [5, 50, 185], [10, 99, 369], [45, 446, 1661]]) {
    for (const [resolution, cents] of [['480p', low], ['1080p', full]] as const) {
      const input = { modelId, mode: 'i2v', resolution, durationSec };
      const first = await publicQuote({ ...input, referenceImageCount: 1 });
      assert.equal(first.status, 'exact');
      if (first.status === 'exact') assert.equal(first.amountCents, cents);
      assert.deepEqual(await publicQuote({ ...input, audio: true, referenceImageCount: 2 }), first);
      assert.equal((await quote({ engine, mode: 'i2v', durationSec, resolution, inputImageCount: 2,
        addons: { audio: true }, membershipTier: 'pro' })).totalCents, cents);
    }
  }
});

test('fal LIST and dated evidence are visible in Admin Pricing for both endpoints and resolutions', () => {
  const coverage = adminTariffCoverage(modelId);
  for (const mode of ['t2v', 'i2v']) {
    for (const [resolution, amountUsd] of [['480p', 0.66], ['1080p', 2.46]] as const) {
      const { scenario } = chooseCustomerTariffScenario(coverage.scenarios, { mode, resolution, durationSec: '10' });
      const admin = providerComparisonForTariffScenario(scenario);
      assert.equal(admin.executionProvider, 'fal');
      assert.equal(admin.audio, true);
      assert.equal(admin.publishedList?.amountUsd, amountUsd);
      assert.equal(admin.publishedList?.checkedAt, '2026-12-22');
      assert.equal(admin.publishedList?.sourceUrl,
        `https://fal.ai/models/kling/v4.5-preview/${mode === 't2v' ? 'text-to-video' : 'image-to-video'}`);
      assert.equal(admin.catalogReference?.amountUsd, amountUsd);
      assert.equal(publishedSupplierEstimate(scenario.context, 'other'), null);
    }
  }
});

test('the estimator and live Pricing matrix use current quotes with no silent variant or 720p/4K', async () => {
  const option = buildEngineOption(entry, engine, engine, getPricingKernel(), {});
  assert.ok(option);
  assert.deepEqual(option.resolutions.map(row => [row.value, row.rate]), [['480p', null], ['1080p', null]]);
  assert.equal(option.defaultDuration, 10);
  assert.deepEqual(option.durationOptions.map(row => row.value), Array.from({ length: 43 }, (_, index) => index + 3));
  assert.equal(option.audioIncluded, true);
  assert.equal(option.audioToggle, false);
  for (const locale of ['en', 'fr', 'es'] as const) {
    const data = await buildCurrentVideoPricingData(locale, publicQuote, async () => [engine]);
    const [row] = data.video.rows;
    assert.equal(row.id, modelId);
    assert.equal(row.quotes['entry-route'].amountCents, 99);
    assert.match(row.quotes['entry-route'].note ?? '', /480p/i);
    assert.equal(row.quotes['8s-1080p'].amountCents, 296);
    assert.equal(row.quotes['10s-1080p'].amountCents, 369);
    assert.equal(row.quotes['10s-1080p-audio'].amountCents, 369);
    for (const id of ['5s-720p', '10s-720p', '4k-route'] as const) assert.equal(row.quotes[id].status, 'unsupported');
  }
});

test('invalid selections, missing cells and inactive pricing fail before any legacy quote', async () => {
  const context: PricingContext = { engine, mode: 't2v', resolution: '1080p', durationSec: 10 };
  for (const invalid of [
    { durationSec: 2 }, { durationSec: 46 }, { durationSec: 3.5 }, { durationSec: NaN }, { durationOption: 'auto' },
    { resolution: '720p' }, { resolution: '4k' }, { resolution: '' }, { mode: 'fl2v' }, { mode: 'ref2v' },
    { mode: 'v2v' }, { mode: 'extend' }, { aspectRatio: '5:4' }, { hasVideoInput: true },
    { inputVideoDurationSec: 3 }, { inputAudioDurationSec: 3 }, { referenceImageCount: 1 },
    { mode: 'i2v', referenceImageCount: 3 }, { inheritedDurationSec: 10 },
  ] as const) {
    assert.equal(resolvePublicModelScenario({ modelId, mode: 't2v', resolution: '1080p', durationSec: 10, ...invalid }), null);
    await assert.rejects(quote({ ...context, ...invalid }));
  }
  for (const invalid of [{ mode: undefined }, { currency: 'EUR' }, { workflowStep: 'draft' }, { workflowStep: 'final' },
    { addons: { audio: false } }, { addons: { audio_off: true } }, { addons: { voice_control: true } },
    { addons: { upscale4k: true } }, { addons: { hdr: true } }, { seedanceSourceAspectRatio: '16:9' },
    { complexity: 'high' }, { maxOutputTokens: 50 }, { enableImageSearch: true }] as const) {
    await assert.rejects(quote({ ...context, ...invalid }));
  }
  const input = { modelId, mode: 't2v', resolution: '1080p', durationSec: 10 };
  for (const invalid of [{ audio: false }, { voiceControl: true }, { hdr: true }, { draftId: 'draft' }, { workflowStep: 'final' },
    { mode: 'i2v', aspectRatio: '16:9' }, { mode: 'i2v', referenceImageCount: 0 }]) {
    assert.deepEqual(await publicQuote({ ...input, ...invalid }), { status: 'unavailable' });
  }
  for (const unavailable of [{ ...state, active: false }, { ...state, versionedCells: [] }, { status: 'unavailable' as const }]) {
    await assert.rejects(computeCanonicalBillingSnapshot(context, {
      pricingPolicy, loadCustomerTariffState: async () => unavailable,
    }), /tariff/i);
  }
  assert.throws(() => quotePublicPricing({
    facts: buildPublicPricingFacts(context).facts, scenario: { id: 'legacy', engineId: modelId },
  }), /tariff/i);
});
