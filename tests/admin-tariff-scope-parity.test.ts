import assert from 'node:assert/strict';
import test from 'node:test';
import { collectSellableManualTariffCoverage, gptImage26TariffScenarios } from '../frontend/lib/pricing-audit/manual-tariff-coverage';
import { klingV4FamilyTariffScenarios } from '../frontend/lib/pricing-audit/kling-v4-tariff-scenario';
import { seedanceWorkflowScenarios } from '../frontend/lib/pricing-audit/seedance-workflow-scenarios';
import { adminTariffCoverage } from '../frontend/server/pricing-admin/customer-tariff-service';
import {
  buildAllModelComparisonScenarios, selectInventoryTariffScenario, selectRepresentativeTariffScenario,
} from '../frontend/server/pricing-admin/policy-read-model';

test('scoped options and representative quotes match the exhaustive catalogue across all model families', () => {
  const { scenarios } = collectSellableManualTariffCoverage();
  const published = new Set(scenarios.map(row => row.modelId));
  const prepared = [...klingV4FamilyTariffScenarios(), ...gptImage26TariffScenarios()];
  const comparison = [...scenarios, ...prepared];
  const full = [...scenarios, ...prepared.filter(row => !published.has(row.modelId)), ...seedanceWorkflowScenarios(scenarios)];
  const models = new Set(full.map(row => row.modelId));
  assert.ok(models.size > 40);
  for (const modelId of models) {
    const expected = full.filter(s => s.modelId === modelId);
    const actual = adminTariffCoverage(modelId);
    assert.deepEqual(actual.scenarios.map(row => row.id), expected.map(row => row.id), modelId);
  }
  assert.deepEqual(adminTariffCoverage('unknown-model').scenarios, []);
  for (const { scenario, entry } of buildAllModelComparisonScenarios()) {
    const selected = selectInventoryTariffScenario(entry, scenario);
    const expected = selectRepresentativeTariffScenario(entry, scenario, comparison.filter(s => s.modelId === entry.id));
    assert.ok(selected && expected, entry.id);
    assert.equal(selected.id, expected.id, entry.id);
    assert.deepEqual(selected.context, expected.context, entry.id);
    assert.deepEqual(selected.quantities, expected.quantities, entry.id);
  }
});
