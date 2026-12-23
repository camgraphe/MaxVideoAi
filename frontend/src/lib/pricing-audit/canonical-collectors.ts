import { isSeedance26EngineId } from '@/lib/seedance-model-variants';
import { isKlingImageV4EngineId } from '@/lib/image/kling-image-v4';
import { isNewSeedreamEngineId } from '@/lib/image/seedream-pricing';
import { isGptImage26EngineId } from '@/lib/image/gptImage26';
import { isHappyWanEngineId } from '@/lib/happywan';
import { MAGI_2_ID } from '@/lib/magi-2';
import { isKlingV4SubjectEngineId } from '@/lib/kling-v4-family';
import {
  quoteHistoricalCanonicalAuditScenarios,
  resolveCanonicalAdminScenarioPolicy,
} from '@/server/pricing-admin/canonical-scenarios';

import { buildPricingAuditScenarios } from './scenarios';
import type { FrozenPricingOutput } from './types';
import { NANO21_ENGINE_ID } from '@/lib/nano-banana-2-1';
import { NANO_BANANA_3_ENGINE_ID } from '@/lib/image/nano-banana-3';

export type CanonicalPricingAuditOutput = FrozenPricingOutput & {
  engineId: string;
  policySource: 'database' | 'versioned';
  policyRuleId: string;
};

function formatUsd(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(cents / 100);
}

export function collectCanonicalPricingOutputs(
  baselineRows: FrozenPricingOutput[]
): CanonicalPricingAuditOutput[] {
  // These models use native customer tariffs. Their current quotes are
  // qualified independently; pricing publication cannot create a historical
  // supplier-cost/percentage-margin baseline that never existed.
  const scenarios = buildPricingAuditScenarios({ scope: 'historical' }).filter(
    (scenario) => !isSeedance26EngineId(scenario.engineId) && scenario.engineId !== 'seedance-2-5-flash' && !isNewSeedreamEngineId(scenario.engineId) && scenario.engineId !== NANO21_ENGINE_ID && !isKlingV4SubjectEngineId(scenario.engineId) && !isGptImage26EngineId(scenario.engineId)
      && scenario.engineId !== NANO_BANANA_3_ENGINE_ID && scenario.engineId !== MAGI_2_ID
      && scenario.engineId !== 'kling-v4-5-preview'
      && !isKlingImageV4EngineId(scenario.engineId) && !isHappyWanEngineId(scenario.engineId)
  );
  const baselineById = new Map(baselineRows.map((row) => [row.scenarioId, row]));
  const canonicalById = new Map(
    quoteHistoricalCanonicalAuditScenarios({ databaseRules: [], scenarios }).map((outcome) => [outcome.scenarioId, outcome])
  );

  return scenarios
    .map((scenario): CanonicalPricingAuditOutput => {
      const outcome = canonicalById.get(scenario.id);
      const baseline = baselineById.get(scenario.id);
      if (!outcome || outcome.status === 'unsupported') {
        if (!baseline) throw new Error(`Missing unsupported frozen pricing row ${scenario.id}`);
        const resolved = resolveCanonicalAdminScenarioPolicy({ databaseRules: [], scenario });
        return {
          ...baseline,
          engineId: scenario.engineId,
          policySource: resolved.source,
          policyRuleId: resolved.sourceRuleId,
        };
      }
      const quote = outcome;
      const displayedAmount =
        scenario.surface === 'pricing-hub' ||
        scenario.surface === 'model-page' ||
        scenario.surface === 'estimator' ||
        scenario.surface === 'price-chip'
          ? formatUsd(quote.customerTotalCents)
          : undefined;
      const structuredDataAmount = scenario.surface === 'json-ld' ? (quote.customerTotalCents / 100).toFixed(2) : undefined;
      const row: CanonicalPricingAuditOutput = {
        scenarioId: scenario.id,
        surface: scenario.surface,
        engineId: scenario.engineId,
        currency: quote.currency,
        vendorSubtotalCents: quote.vendorSubtotalCents,
        marginCents: quote.marginCents,
        surchargeCents: quote.surchargeCents,
        customerTotalCents: quote.customerTotalCents,
        unit: quote.unit,
        quantity: quote.quantity,
        policySource: quote.policyProvenance.source,
        policyRuleId: quote.policyProvenance.sourceRuleId,
        ...(displayedAmount ? { displayedAmount } : {}),
        ...(structuredDataAmount ? { structuredDataAmount } : {}),
        ...(scenario.equivalenceKey ? { equivalenceKey: scenario.equivalenceKey } : {}),
        ...(scenario.compatibilityProfile ? { compatibilityProfile: scenario.compatibilityProfile } : {}),
      };
      return row;
    })
    .sort((left, right) => left.scenarioId.localeCompare(right.scenarioId));
}
