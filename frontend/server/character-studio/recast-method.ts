import type { RecastMethod } from '@/lib/character-studio-recast-format';
import { isHappyWanSourceDuration } from '@/lib/happywan';
import type { PublicModelQuoteInput } from '@/lib/pricing-public-model-contract';

export function recastEngine(method: RecastMethod = 'direct') {
  return method === 'match' ? 'happywan' : 'wan-3-prime';
}

export function isRecastRoute(engineId: string, mode: string | null | undefined) {
  return engineId === 'happywan' ? mode === 'v2v'
    : engineId === 'wan-3-prime' && (mode === 'i2v' || mode === 'ref2v' || mode === 'v2v');
}

// An edit has one measured source. Neither length nor framing is a provider
// override. Pricing includes the incoming passage and the inherited output.
export function matchRecastScenario(sourceSeconds: number, resolution: string, audio: boolean, product = false): PublicModelQuoteInput {
  if (!isHappyWanSourceDuration(sourceSeconds)) throw new Error('RECAST_PRICING_UNAVAILABLE');
  return {
    modelId: recastEngine('match'), mode: 'v2v', resolution, durationSec: sourceSeconds,
    inputVideoDurationSec: sourceSeconds, hasVideoInput: true, referenceImageCount: product ? 2 : 1, audio,
  };
}
