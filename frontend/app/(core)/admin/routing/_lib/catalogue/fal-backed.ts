import { KLING_V4_ASPECT_RATIOS, KLING_V4_ENDPOINTS, KLING_V4_PROMPT_MAX_CHARS } from '@/config/fal-engines/kling-v4';
import { klingV4PricingUsage } from '@/lib/kling-v4-pricing';
import type { PurchaseCandidate } from '@/lib/video-purchase-decision';
import { KLING_V4_SANDBASE_MODEL, klingV4SandBasePlan } from '@/server/video-providers/videorouter/kling-v4';
import { MINIMAX_H3_WAVESPEED_MODEL, minimaxH3PromptExtend, minimaxH3WaveSpeedPlan } from '@/server/video-providers/videorouter/minimax-h3';
import type { ComparisonRequest } from './types';
import { H3_MAX_SANDBASE_MODEL, h3MaxSandBasePlan } from '@/server/video-providers/videorouter/minimax-h3-max';

function falBackedShape(r: ComparisonRequest) {
  return { mode: r.mode, resolution: r.resolution.toLowerCase(), durationSec: r.durationSec, aspectRatio: r.aspectRatio,
    referenceImageCount: r.images - Number(r.hasStartFrame === true) };
}

function mediaExclusion(r: ComparisonRequest) {
  if (r.hasStartFrame === undefined || typeof r.hasEndFrame !== 'boolean' || typeof r.hasVideo !== 'boolean' ||
      typeof r.hasAudioReference !== 'boolean' || typeof r.hasDocument !== 'boolean') return 'Media roles are unverified';
  if (r.hasVideo || r.hasAudioReference || r.hasDocument || r.inputVideoSeconds !== 0 || r.referenceVideoSeconds?.length)
    return 'Source video, audio or document outside this image-only comparison';
  if (r.mode === 'i2v') return r.hasStartFrame && r.images === 1 ? null : 'A start frame is required for image to video';
  if (r.hasStartFrame || r.hasEndFrame) return 'Frame controls outside image to video';
  if (r.mode === 't2v' && r.images === 0 || r.mode === 'ref2v' && Number.isInteger(r.images) && r.images > 0) return null;
  return 'Unreviewed mode or reference count';
}

function brokerInputExclusion(r: ComparisonRequest) {
  const media = mediaExclusion(r);
  if (media) return media;
  if (r.hasUnpricedOptions !== false || r.requiresDirectControls) return 'Advanced controls unverified or outside the adapter';
  if (r.audioEnabled !== true) return 'Native audio must be enabled and verified';
  if (r.hasSeed !== false) return 'Seed control present or unverified';
  if (r.images > 0 && r.ownedReferenceImages !== true) return 'Image ownership is unverified';
  if (!Number.isSafeInteger(r.promptCharacters) || !r.promptCharacters || r.promptCharacters < 1)
    return 'Nonempty prompt is unverified';
  if (r.engineId === 'kling-v4' && r.promptCharacters > KLING_V4_PROMPT_MAX_CHARS) return 'Prompt exceeds the Kling limit';
  if (r.promptExpansionEnabled !== undefined) return 'Unexpected prompt expansion switch';
  if (r.engineId === 'minimax-h3' && (r.h3PromptExpansion === undefined || minimaxH3PromptExtend(r.h3PromptExpansion) === null))
    return 'WaveSpeed needs a verified, compatible prompt expansion mode';
  return null;
}

export function falBackedBrokerOffer(r: ComparisonRequest): PurchaseCandidate<'videorouter'> {
  const h3 = r.engineId === 'minimax-h3';
  const max = r.engineId === 'minimax-h3-max';
  const host = max ? 'SandBase H3 Max' : h3 ? 'WaveSpeed H3' : 'SandBase Kling V4';
  const sourceUrl = 'https://videorouter.sh/video/' + (max ? H3_MAX_SANDBASE_MODEL : h3 ? MINIMAX_H3_WAVESPEED_MODEL : KLING_V4_SANDBASE_MODEL);
  const shape = { ...falBackedShape(r), promptCharacters: r.promptCharacters, referenceTokenBudget: r.referenceTokenBudget };
  const quote = max ? h3MaxSandBasePlan : h3 ? minimaxH3WaveSpeedPlan : klingV4SandBasePlan;
  const evidence = brokerInputExclusion(r) ?? (max && r.h3PromptExpansion !== 'balanced' ? 'SandBase uses its documented Balanced default' : null);
  const plan = quote(shape, Number.MAX_SAFE_INTEGER);
  const offer = plan?.candidates.find(c => c.provider === 'videorouter');
  if (!offer || evidence) return {
    provider: 'videorouter', tariff: host + ' · standard fee', sourceUrl, costMicros: null,
    excluded: evidence ?? `No pinned ${host} tariff for ${r.mode}, ${r.durationSec} s at ${r.resolution}, ${r.aspectRatio ?? 'unspecified framing'} and ${shape.referenceImageCount} reference images`,
  };
  const adaptation = h3 && r.h3PromptExpansion === 'balanced' ? ' · prompt_extend=true approximates Balanced' : '';
  return { ...offer, provider: 'videorouter', sourceUrl, tariff: offer.tariff + adaptation };
}

export function klingV4FalQuote(r: ComparisonRequest): PurchaseCandidate<'fal'> {
  const nativeRatio = r.mode === 'i2v' ? r.aspectRatio === null
    : KLING_V4_ASPECT_RATIOS.some(ratio => r.aspectRatio === ratio) || (r.mode === 'ref2v' && r.aspectRatio === 'auto');
  let excluded = mediaExclusion(r);
  if (!excluded && (!nativeRatio || r.images > 10 || r.hasSeed || r.hasUnpricedOptions || r.requiresDirectControls || r.audioEnabled === false))
    excluded = 'Outside reviewed Fal Kling V4 settings';
  let costMicros = null;
  if (!excluded && (r.mode === 't2v' || r.mode === 'i2v' || r.mode === 'ref2v')) {
    try {
      const usage = klingV4PricingUsage({ mode: r.mode, durationSec: r.durationSec, resolution: r.resolution.toLowerCase(), hasVideoInput: false });
      costMicros = Math.round(usage.supplierExactCents * 10_000);
    } catch {
      excluded = 'Unsupported Fal duration or resolution';
    }
  }
  const endpoint = KLING_V4_ENDPOINTS[r.mode as keyof typeof KLING_V4_ENDPOINTS];
  return { provider: 'fal', terminal: true, excluded, costMicros, tariff: 'Fal Kling V4 SDR · output seconds',
    sourceUrl: 'https://fal.ai/models/' + (endpoint ?? 'kling/v4') };
}
