import assert from 'node:assert/strict';
import test from 'node:test';

import { seedance26PricingIds } from './helpers/seedance-26-launch-presets';
import { MAGI_2_ID } from '../frontend/lib/magi-2';
import { collectInitialCustomerTariffCoverage } from '../frontend/server/pricing/customer-tariff-initialization-baseline';
import { buildCustomerTariffSeed } from '../frontend/server/pricing/customer-tariff-seed.ts';
import { collectSellableManualTariffCoverage } from '../frontend/lib/pricing-audit/manual-tariff-coverage.ts';

const coverage = collectSellableManualTariffCoverage();
const scenarios = coverage.scenarios.slice(0, 3);
const baseline = { at: '2026-09-29T12:00:00.000Z', registryHash: 'reviewed-registry', databaseIdentity: 'reviewed-database',
  gaps: [], rows: scenarios.map((scenario, index) => ({ scenarioId: scenario.id, customerCents: 95 + index,
    currency: 'USD', policySource: 'database', ruleId: 'default' })) };

test('historical seed coverage preserves existing scenarios and excludes separate launch tariffs', () => {
  const launchModels = new Set(['happywan', 'happywan-prime', MAGI_2_ID, 'kling-v4-5-preview', ...seedance26PricingIds]);
  const hasHistoricalBaseline = ({ modelId }: { modelId: string }) => !launchModels.has(modelId);
  const launchScenarios = coverage.scenarios.filter((scenario) => !hasHistoricalBaseline(scenario));
  assert.deepEqual(new Set(launchScenarios.map(({ modelId }) => modelId)), launchModels);
  const initial = collectInitialCustomerTariffCoverage();
  assert.deepEqual(initial.scenarios.map(({ id }) => id), coverage.scenarios.filter(hasHistoricalBaseline).map(({ id }) => id));
  assert.deepEqual(initial.gaps, coverage.gaps.filter(hasHistoricalBaseline));
});

test('initial explicit tariffs copy the recorded customer cents without recalculating a margin', () => {
  const gaps = [{ modelId: 'fixture-model', reason: 'unresolved trusted input duration' }];
  const seed = buildCustomerTariffSeed({ baseline, scenarios, registryHash: baseline.registryHash, coverageGaps: gaps });
  assert.deepEqual(seed.cells.map((cell) => cell.price), [95, 96, 97].map((customerCents) => ({ kind: 'fixed', customerCents })));
  assert.deepEqual(seed.cells.map((cell) => cell.selector), scenarios.map((scenario) => scenario.selector));
  assert.equal(seed.activationReady, false);
  assert.equal(seed.coverageGapCount, 1);
});

test('stale registry, missing quotes, duplicates and invalid amounts reject the entire seed', () => {
  const input = { baseline, scenarios, registryHash: baseline.registryHash, coverageGaps: [] };
  assert.throws(() => buildCustomerTariffSeed({ ...input, registryHash: 'changed' }), /registry/i);
  assert.throws(() => buildCustomerTariffSeed({ ...input, baseline: { ...baseline, rows: baseline.rows.slice(1) } }), /coverage/i);
  assert.throws(() => buildCustomerTariffSeed({ ...input, baseline: { ...baseline, rows: [...baseline.rows, baseline.rows[0]!] } }), /duplicate/i);
  assert.throws(() => buildCustomerTariffSeed({ ...input, baseline: { ...baseline, rows: baseline.rows.map((row) => ({ ...row, customerCents: -1 })) } }), /amount/i);
});
