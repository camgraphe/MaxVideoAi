import type { GeneratePayload } from '@/lib/fal-types';
import { buildMinimaxH3FalRequest } from '@/lib/minimax-h3';
import { calculateMinimaxH3ProviderPrice } from '@/lib/minimax-h3-pricing';
import { MINIMAX_H3_FIXED_ASPECT_RATIOS, MINIMAX_H3_ID } from '@/src/config/fal-engines/minimax-h3';
import { buildFalBackedPinnedRequest, falBackedPlan, hasReviewedFields, matchesFalBackedShape, projectFalMedia,
  type FalBackedProjection, type FalBackedShape } from './fal-backed-shape';

export const MINIMAX_H3_WAVESPEED_MODEL = 'minimax/h3/wavespeed';
const mediaSlots = { references: ['reference_image_urls'], start: ['image_url'], end: ['end_image_url'] };
const mediaFields = { references: 'reference_image_urls', start: 'image_url' };
const reviewedFalFields = ['prompt', 'duration', 'resolution', 'aspect_ratio', 'reference_image_urls', 'image_url', 'end_image_url', 'prompt_expansion_mode'];

export function minimaxH3VideoRouterEnabled() {
  return process.env.MINIMAX_H3_VIDEOROUTER_CANARY === 'public' && Boolean(process.env.VIDEOROUTER_API_KEY?.trim());
}

export function minimaxH3PromptExtend(mode: unknown) {
  if (mode === undefined || mode === 'balanced') return true;
  if (mode === 'disabled') return false;
  return null;
}

export function minimaxH3WaveSpeedPlan(shape: FalBackedShape, ceilingMicros: number, promoCheckAt?: number) {
  const resolution = shape.resolution.toUpperCase();
  if ((resolution !== '480P' && resolution !== '768P') || !matchesFalBackedShape(shape, 5, 15, 9, MINIMAX_H3_FIXED_ASPECT_RATIOS)) return null;
  const fal = calculateMinimaxH3ProviderPrice({ durationSec: shape.durationSec, resolution, referenceImageCount: shape.referenceImageCount });
  // WaveSpeed has no image surcharge. Fal charges per additional reference after the fifth.
  const hostSubtotalMicros = (resolution === '480P' ? 40_000 : 80_000) * shape.durationSec;
  return falBackedPlan(MINIMAX_H3_ID, 'WaveSpeed H3 ' + resolution, 'Fal H3 ' + resolution,
    hostSubtotalMicros, Math.round(fal.subtotalUsd * 1_000_000), ceilingMicros, promoCheckAt);
}

export function minimaxH3WaveSpeedProjection(payload: GeneratePayload): FalBackedProjection | null {
  if (payload.engineId !== MINIMAX_H3_ID || !hasReviewedFields(payload, ['extraInputValues', 'shotType', 'fps']) ||
      (payload.fps != null && payload.fps !== 24) ||
      (payload.shotType != null && !(payload.mode === 'i2v' && payload.shotType === 'customize'))) return null;
  const extra = payload.extraInputValues;
  if (extra != null && (typeof extra !== 'object' || Array.isArray(extra) || Object.keys(extra).some(key => key !== 'prompt_expansion_mode'))) return null;
  const promptExtend = minimaxH3PromptExtend(extra?.prompt_expansion_mode);
  if (promptExtend == null) return null;
  try {
    const { requestBody: body } = buildMinimaxH3FalRequest(payload);
    if (Object.keys(body).some(key => !reviewedFalFields.includes(key)) || typeof body.prompt !== 'string' || !body.prompt ||
        typeof body.duration !== 'number' || body.duration !== payload.durationSec || typeof body.resolution !== 'string' || !payload.mode) return null;
    const urls = projectFalMedia(payload, body, mediaSlots, mediaFields);
    if (!urls || (payload.mode === 'ref2v' && new Set(payload.inputs?.map(input => input.assetId!.trim())).size !== urls.length)) return null;
    const projection = {
      mode: payload.mode, durationSec: body.duration, resolution: body.resolution.toLowerCase(), prompt: body.prompt, promptExtend, urls,
      aspectRatio: typeof body.aspect_ratio === 'string' ? body.aspect_ratio : null, referenceImageCount: payload.mode === 'ref2v' ? urls.length : 0,
    };
    return minimaxH3WaveSpeedPlan(projection, Number.MAX_SAFE_INTEGER) ? projection : null;
  } catch {
    return null;
  }
}

export function minimaxH3WaveSpeedRequest(projection: FalBackedProjection, urls: string[], maximumUsd: number) {
  return buildFalBackedPinnedRequest(projection, urls, maximumUsd, MINIMAX_H3_WAVESPEED_MODEL, 'wavespeed', 'wavespeed/minimax-h3-native');
}
