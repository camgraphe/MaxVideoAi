import type { GeneratePayload } from '@/lib/fal-types';
import { buildMinimaxH3MaxFalRequestFromPayload } from '@/lib/minimax-h3-max';
import { calculateMinimaxH3MaxProviderCost } from '@/lib/minimax-h3-max-pricing';
import { MINIMAX_H3_MAX_ID } from '@/config/fal-engines/minimax-h3-max';
import { buildFalBackedPinnedRequest, falBackedPlan, hasReviewedFields, matchesFalBackedShape,
  projectFalMedia, type FalBackedProjection, type FalBackedShape } from './fal-backed-shape';

export const H3_MAX_SANDBASE_MODEL = 'minimax/h3-max/sandbase';
const slots = { references: ['reference_image_urls'], start: [], end: [] };
const fields = { references: 'reference_image_urls', start: 'image_url' };

export function h3MaxSandBaseEnabled() {
  return process.env.MINIMAX_H3_MAX_VIDEOROUTER_CANARY === 'public' && Boolean(process.env.VIDEOROUTER_API_KEY?.trim());
}

export function h3MaxSandBasePlan(shape: FalBackedShape, ceilingMicros: number, promoCheckAt?: number) {
  if (shape.mode !== 'ref2v' || shape.resolution.toLowerCase() !== '768p' ||
      !matchesFalBackedShape(shape, 5, 15, 3, ['16:9']) || !Number.isSafeInteger(shape.referenceTokenBudget) ||
      (shape.referenceTokenBudget ?? -1) < 0) return null;
  const fal = calculateMinimaxH3MaxProviderCost({ mode: 'ref2v', resolution: '768P',
    durationSec: shape.durationSec, referenceTokenBudget: shape.referenceTokenBudget });
  return falBackedPlan(MINIMAX_H3_MAX_ID, 'SandBase H3 Max 768p', 'Fal H3 Max 768p with reference budget',
    64_000 * shape.durationSec, Math.round(fal.providerCostUsd * 1e6), ceilingMicros, promoCheckAt);
}

export function h3MaxSandBaseProjection(payload: GeneratePayload, referenceTokenBudget?: number): FalBackedProjection | null {
  if (payload.engineId !== MINIMAX_H3_MAX_ID || payload.mode !== 'ref2v' ||
      !hasReviewedFields(payload, ['extraInputValues', 'fps']) || (payload.fps != null && payload.fps !== 24)) return null;
  const extra = payload.extraInputValues;
  if (extra != null && (typeof extra !== 'object' || Array.isArray(extra) ||
      Object.keys(extra).some(key => key !== 'prompt_expansion_mode') ||
      (extra.prompt_expansion_mode !== undefined && extra.prompt_expansion_mode !== 'balanced'))) return null;
  try {
    const { requestBody } = buildMinimaxH3MaxFalRequestFromPayload(payload);
    const urls = projectFalMedia(payload, requestBody, slots, fields);
    if (!urls || new Set(payload.inputs?.map(input => input.assetId!.trim())).size !== urls.length ||
        typeof requestBody.duration !== 'number' || requestBody.duration !== payload.durationSec || requestBody.prompt_expansion_mode !== 'balanced' ||
        typeof requestBody.prompt !== 'string') return null;
    const shape = { mode: payload.mode, durationSec: requestBody.duration, resolution: String(requestBody.resolution).toLowerCase(),
      aspectRatio: payload.aspectRatio, referenceImageCount: urls.length, referenceTokenBudget, prompt: requestBody.prompt, urls };
    return h3MaxSandBasePlan(shape, Number.MAX_SAFE_INTEGER) ? shape : null;
  } catch {
    return null;
  }
}

export function h3MaxSandBaseRequest(projection: FalBackedProjection, urls: string[], maximumUsd: number) {
  // The host defaults to Balanced. VideoRouter ignores the native string and refuses its own boolean on this host.
  return buildFalBackedPinnedRequest(projection, urls, maximumUsd, H3_MAX_SANDBASE_MODEL, 'sandbase', 'sandbase/h3-max');
}
