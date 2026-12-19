import assert from 'node:assert/strict';
import test from 'node:test';
import { seedance26CustomerTariffs as cells } from '../frontend/config/seedance-26-customer-tariffs';
import { getBaseEngineIncludingHidden } from '../frontend/src/lib/engines';
import { buildManualTariffCoverageScenario } from '../frontend/lib/pricing-audit/manual-tariff-coverage';
import { computeCanonicalBillingSnapshot } from '../frontend/server/pricing/quote-billing';
import { getBytePlusVideoListRate } from '../frontend/server/byteplus-list-tariff';
import { estimateBytePlusBillableTokens } from '../frontend/server/byteplus-accounting';
import type { PricingContext } from '../frontend/src/lib/pricing-context';

const state = { status: 'loaded' as const, active: true, revision: 1, versionedCells: cells, databaseCells: [] };

test('every 2.6 retail cell matches the real billing selector and whole-shot supplier basis, audio on and off', async () => {
  assert.equal(cells.length, 1620);
  assert.equal(new Set(cells.map(cell => cell.id)).size, cells.length);
  for (const cell of cells) {
    const { engineId, mode, resolution, aspectRatio } = cell.selector;
    const engine = getBaseEngineIncludingHidden(engineId);
    assert.ok(engine && resolution && aspectRatio);
    const flash = engineId === 'seedance-2-6-flash';
    const durationSec = Number(cell.selector.durationSec);
    const hasVideoInput = cell.selector.billingInputType === 'video_input';
    const billingInputType = hasVideoInput ? 'video_input' : 'no_video_input';
    const inputVideoDurationSec = hasVideoInput ? (mode === 'v2v' ? durationSec : 2) : undefined;
    const estimate = estimateBytePlusBillableTokens({ engineId, resolution, aspectRatio, billingInputType, durationSec, inputVideoDurationSec });
    assert.ok(estimate);
    const list = getBytePlusVideoListRate({profile: flash ? 'seedance26Flash' : 'seedance26', billingInputType, resolution});
    const cents = Math.ceil(estimate.tokenCount * list.unitPriceUsdPer1kTokens * (flash ? 1.6 : 2) / 10 - 1e-9);
    if (!hasVideoInput) assert.deepEqual(cell.price, { kind: 'fixed', customerCents: cents });
    else assert.equal(cell.price.kind, 'unit_components');
    for (const audio of [true, false]) {
      const context = { engine, mode, durationSec, resolution, aspectRatio, hasVideoInput, inputVideoDurationSec, addons: { audio } } as PricingContext;
      const selector = buildManualTariffCoverageScenario(context, cell.id).selector;
      assert.deepEqual(selector, hasVideoInput ? { ...cell.selector, inputVideoDurationSec: String(inputVideoDurationSec) } : cell.selector);
      const snapshot = await computeCanonicalBillingSnapshot(context, {loadCustomerTariffState: async () => ({ ...state, versionedCells: [cell] })});
      assert.equal(snapshot.totalCents, cents, cell.id);
    }
  }
});

test('missing tariffs fail closed and neither model can use unpriced tiers', async () => {
  for (const engineId of ['seedance-2-6', 'seedance-2-6-flash']) {
    const engine = getBaseEngineIncludingHidden(engineId)!;
    const context: PricingContext = { engine, mode: 't2v', durationSec: 5, resolution: '720p', aspectRatio: '16:9' };
    await assert.rejects(computeCanonicalBillingSnapshot(context,
      { loadCustomerTariffState: async () => ({ ...state, versionedCells: [] }) }), /tariff/i);
    for (const resolution of engineId.endsWith('flash') ? ['480p', '4k'] : ['480p']) {
      await assert.rejects(computeCanonicalBillingSnapshot({ ...context, resolution },
        { loadCustomerTariffState: async () => state }));
    }
    for (const invalid of [{ aspectRatio: '1:1' }, { aspectRatio: 'auto' }, { durationSec: 4.5 }, { durationSec: 31 }, { mode: 'ref2v' as const }]) {
      await assert.rejects(computeCanonicalBillingSnapshot({ ...context, ...invalid },
        { loadCustomerTariffState: async () => state }), /tariff/i);
    }
    for (const inputVideoDurationSec of [0,1.99,30.01]) {
      await assert.rejects(computeCanonicalBillingSnapshot({ ...context, mode:'ref2v', hasVideoInput:true, inputVideoDurationSec },
        { loadCustomerTariffState: async () => state }));
    }
    await assert.rejects(computeCanonicalBillingSnapshot({ ...context, hasVideoInput: true },
      { loadCustomerTariffState: async () => state }));
  }
});
