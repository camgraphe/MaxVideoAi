import { isRecastRoute } from './recast-method';
import { quotePublicModelScenario, resolvePublicModelScenario } from '@/server/pricing/quote-public-model-scenario';
import type { PublicModelQuoteInput, PublicModelQuote } from '@/lib/pricing-public-model-contract';
import { buildRecastPricingFacts, computeCanonicalRecastBillingSnapshot } from '@/server/pricing/quote-recast';
import type { ResolveServerPricingPolicyDependencies } from '@/server/pricing/resolve-pricing-policy';

export function resolveRecastPricingContext(input: PublicModelQuoteInput) {
  if (!isRecastRoute(input.modelId, input.mode)) return null;
  if (input.modelId === 'happywan' && (input.inputVideoDurationSec !== input.durationSec || input.hasVideoInput !== true)) return null;
  return resolvePublicModelScenario(input)?.context ?? null;
}

export function buildRecastPublicPricingFacts(input: PublicModelQuoteInput) {
  const context = resolveRecastPricingContext(input);
  return context ? buildRecastPricingFacts(context) : null;
}

/** Price facts only. Never send the account, prompt, media IDs, names or URLs to the public rate reader. */
export async function readRecastPublicPrice(input: PublicModelQuoteInput,
  dependencies: { pricingPolicy?: ResolveServerPricingPolicyDependencies } = {}): Promise<PublicModelQuote> {
  if (!resolveRecastPricingContext(input)) return { status: 'unavailable' };
  return quotePublicModelScenario(input, scenario => computeCanonicalRecastBillingSnapshot(scenario.context, dependencies));
}
