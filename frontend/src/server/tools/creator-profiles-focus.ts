import { AgentApiError } from '@/server/agent-api/errors';
import { quoteCreatorProviderBillingSnapshot } from '@/server/pricing/quote-creator';
import { CREATOR_FOCUS_ENGINE, CREATOR_FOCUS_FIX_ID, estimateTopazFocusCredits, topazFocusCreditCostCents } from './creator-focus-topaz';
import type { PreparedCreatorProfile } from './creator-profiles';

export function creatorFocusSource(prepared: PreparedCreatorProfile) {
  const source = prepared.sources.find(entry => entry.input.role === 'source');
  if (prepared.profile.id !== CREATOR_FOCUS_FIX_ID || prepared.input.toolId !== 'video-focus-fix' || source?.facts.kind !== 'video') {
    throw new AgentApiError('PARAMETER_INVALID', 'Choose an owned source video for focus correction.');
  }
  return { source, strength: prepared.input.settings.strength };
}

/** Account-specific supplier cost basis established by the Topaz release canary. */
export async function quoteCreatorFocusFix(prepared: PreparedCreatorProfile) {
  const { source } = creatorFocusSource(prepared);
  const durationSec = prepared.expectedDurationSec;
  const creditCostCents = topazFocusCreditCostCents();
  if (durationSec == null || creditCostCents == null) throw new AgentApiError('ENGINE_UNAVAILABLE', 'Focus correction pricing is unavailable.');
  const estimate = estimateTopazFocusCredits(source.facts);
  const vendorSubtotalExactCents = Number((estimate.credits * creditCostCents).toFixed(8));
  return quoteCreatorProviderBillingSnapshot({
    toolId: 'video-focus-fix', providerCostBasis: 'estimate',
    facts: { engineId: CREATOR_FOCUS_ENGINE, currency: 'USD', vendorSubtotalExactCents, unit: 'video', quantity: 1 },
    base: { seconds: durationSec, rate: vendorSubtotalExactCents / 100, unit: 'video', amountCents: Math.round(vendorSubtotalExactCents) },
    meta: { profileId: CREATOR_FOCUS_FIX_ID, providerCostKind: 'documented-estimate', provider: 'topaz', estimatedCredits: estimate.credits, frameCount: estimate.frameCount, bitrateKbps: estimate.bitrateKbps, sourceWidth: source.facts.width, sourceHeight: source.facts.height },
  });
}
