import type { GeneratePayload, GenerateAttachment } from '@/lib/fal-types';
import { buildKlingV4FalRequest } from '@/lib/kling-v4';
import { buildMinimaxH3FalRequest } from '@/lib/minimax-h3';
import { buildMinimaxH3MaxFalRequestFromPayload } from '@/lib/minimax-h3-max';
import type { PurchaseCandidate, PurchaseProviderKey } from '@/lib/video-purchase-decision';
import { falBackedVideoRouterProfile } from '@/server/video-providers/videorouter/fal-backed-profiles';
import type { ComparisonRequest } from './comparison-offers';

export function falBackedInputExamples(r: ComparisonRequest, candidates: PurchaseCandidate<PurchaseProviderKey>[]) {
  const profile = falBackedVideoRouterProfile(r.engineId);
  if (!profile) return [];
  const max = r.engineId === 'minimax-h3-max';
  const h3 = r.engineId === 'minimax-h3' || max;
  const attachment = (name: string, slotId: string): GenerateAttachment => ({
    name, slotId, url: 'https://example.invalid/' + name + '.jpg', assetId: name, kind: 'image', type: 'image/jpeg', size: 0,
  });
  const inputs = r.hasStartFrame
    ? [attachment('first', 'image_url'), ...(r.hasEndFrame ? [attachment('last', 'end_image_url')] : [])]
    : Array.from({ length: r.images }, (_, i) => attachment('reference-' + (i + 1), h3 ? 'reference_image_urls' : 'image_urls'));
  const payload: GeneratePayload = {
    engineId: r.engineId, mode: r.mode, durationSec: r.durationSec, resolution: h3 ? r.resolution.toUpperCase() : r.resolution,
    prompt: 'Example prompt', aspectRatio: r.aspectRatio ?? undefined, audio: r.audioEnabled, inputs,
    ...(h3 && r.h3PromptExpansion ? { extraInputValues: { prompt_expansion_mode: r.h3PromptExpansion } } : {}),
  };
  const native = max ? buildMinimaxH3MaxFalRequestFromPayload(payload) : h3 ? buildMinimaxH3FalRequest(payload) : buildKlingV4FalRequest(payload);
  const offer = candidates.find(c => c.provider === 'videorouter');
  const projection = offer?.costMicros != null ? profile.project(payload, r.referenceTokenBudget) : null;
  const host = projection && offer?.costMicros != null ? [{
    provider: 'videorouter' as const, input: profile.request(projection, projection.urls, offer.costMicros / 1e6).body,
  }] : [];
  return [{ provider: 'fal' as const, input: native.requestBody }, ...host];
}
