import { projectCanonicalQuoteToSnapshot, quoteCanonicalPricing } from '@maxvideoai/pricing';
import { isSeedance26EngineId } from '@/lib/seedance-model-variants';
import { isHappyWanEngineId } from '@/lib/happywan';
import { MAGI_2_ID } from '@/lib/magi-2';
import { collectSellableManualTariffCoverage } from '@/lib/pricing-audit/manual-tariff-coverage';
import type { PricingContext } from '@/lib/pricing-context';
import type { PricingPolicyOverrideLoadResult } from '@/lib/pricing-rule-store';
import { buildBillingPricingFacts } from '@/lib/pricing-billing-facts';
import { getVersionedPricingPolicy } from '@/lib/pricing-policy-defaults';
import { isSeedance25LasInputPricing } from '@/server/byteplus-las-tariff';
import { computeCanonicalBillingSnapshot } from './quote-billing';
import { resolveServerBillingPolicy } from './resolve-pricing-policy';
import { newVideoTariffFamily } from '@/lib/pricing-audit/video-operation-tariff-inventory';

/** Dedicated launch tariffs have no historical percentage-policy baseline. */
export function collectInitialCustomerTariffCoverage() {
  const { scenarios, gaps } = collectSellableManualTariffCoverage();
  const hasHistoricalBaseline = ({ modelId }: { modelId: string }) =>
    !isHappyWanEngineId(modelId) && modelId !== MAGI_2_ID && !isSeedance26EngineId(modelId)
    && modelId !== 'kling-v4-5-preview';
  return {
    scenarios: scenarios.filter(hasHistoricalBaseline),
    gaps: gaps.filter(hasHistoricalBaseline),
  };
}

/** Maintenance-only historical reconstruction or explicitly labeled new-offer
 * proposal. Neither branch authorizes a live quote without an active tariff. */
export async function computeCustomerTariffInitializationBaseline(context: PricingContext, policyInput: PricingPolicyOverrideLoadResult) {
  const newOfferFamily = newVideoTariffFamily(context);
  if (!newOfferFamily && !isSeedance25LasInputPricing(context.engine.id, context.mode)) {
    return computeCanonicalBillingSnapshot(context, { pricingPolicy: { loadOverrides: async () => policyInput },
      loadCustomerTariffState: async () => ({ status: 'loaded', active: false, revision: 0, databaseCells: [], versionedCells: [] }) });
  }
  const billing = buildBillingPricingFacts(context, context.engine.pricingDetails, 'USD');
  const { policy, vendorAccountId } = await resolveServerBillingPolicy({ engineId: context.engine.id,
    mode: context.mode, resolution: context.resolution }, context.engine.vendorAccountId, { loadOverrides: async () => policyInput });
  const compatibilityProfile = getVersionedPricingPolicy().compatibilityProfiles.find(profile =>
    profile.id === (policy.rule.compatibilityProfile ?? billing.compatibilityProfileId));
  if (!compatibilityProfile) throw new Error('Historical initialization rounding is unavailable.');
  const quote = quoteCanonicalPricing({ facts: billing.facts, policy, compatibilityProfile,
    scenario: { id: `historical-initialization:${context.engine.id}:${context.resolution}`, engineId: context.engine.id,
      mode: context.mode, resolution: context.resolution, membershipTier: 'member', discountPercent: 0 } });
  return projectCanonicalQuoteToSnapshot({ quote, base: billing.base, addons: billing.addons, vendorAccountId,
    meta: { ...billing.meta, ...(newOfferFamily ? { tariffInitialization: { kind: 'new_offer', family: newOfferFamily, beforeCents: null } }
      : { historicalReconstruction: true }), quoteRequired: true } });
}
