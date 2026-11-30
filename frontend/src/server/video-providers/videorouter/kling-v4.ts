import type { GeneratePayload } from '@/lib/fal-types';
import { buildKlingV4FalRequest } from '@/lib/kling-v4';
import { klingV4PricingUsage } from '@/lib/kling-v4-pricing';
import { KLING_V4_ASPECT_RATIOS } from '@/src/config/fal-engines/kling-v4';
import { buildFalBackedPinnedRequest, falBackedPlan, hasReviewedFields, matchesFalBackedShape, projectFalMedia,
  type FalBackedProjection, type FalBackedShape } from './fal-backed-shape';

export const KLING_V4_SANDBASE_MODEL = 'kuaishou/kling-v4.0/sandbase';
const sandBaseTextPromptLimit = 2500;
const mediaSlots = { references: ['image_urls', 'reference_image_urls', 'reference_images'], start: ['image_url', 'start_image_url', 'first_frame_url'],
  end: ['end_image_url', 'last_frame_url'] };
const mediaFields = { references: 'image_urls', start: 'start_image_url' };
const reviewedFalFields = ['prompt', 'duration', 'resolution', 'aspect_ratio', 'image_urls', 'start_image_url', 'end_image_url'];

export function klingV4VideoRouterEnabled() {
  return process.env.KLING_V4_VIDEOROUTER_CANARY === 'public' && Boolean(process.env.VIDEOROUTER_API_KEY?.trim());
}

export function klingV4SandBasePlan(shape: FalBackedShape, ceilingMicros: number, promoCheckAt?: number) {
  const resolution = shape.resolution.toLowerCase();
  if ((resolution !== '720p' && resolution !== '1080p') || !matchesFalBackedShape(shape, 3, 30, 10, KLING_V4_ASPECT_RATIOS)) return null;
  const fal = klingV4PricingUsage({ mode: shape.mode, resolution, durationSec: shape.durationSec, hasVideoInput: false });
  const hostSubtotalMicros = (resolution === '720p' ? 133_450 : 199_750) * shape.durationSec;
  const hostExclusion = shape.mode === 't2v' && (shape.promptCharacters ?? Infinity) > sandBaseTextPromptLimit
    ? 'SandBase text-to-video requires a verified prompt of 2,500 characters or fewer' : undefined;
  return falBackedPlan('kling-v4', 'SandBase SDR ' + resolution, 'Fal Kling V4 SDR ' + resolution,
    hostSubtotalMicros, Math.round(fal.supplierExactCents * 10_000), ceilingMicros, promoCheckAt, hostExclusion);
}

export function klingV4SandBaseProjection(payload: GeneratePayload): FalBackedProjection | null {
  if (payload.engineId !== 'kling-v4' || !hasReviewedFields(payload)) return null;
  try {
    const { requestBody: body } = buildKlingV4FalRequest(payload);
    if (Object.keys(body).some(key => !reviewedFalFields.includes(key)) || typeof body.prompt !== 'string' || !body.prompt ||
        typeof body.duration !== 'number' || body.duration !== payload.durationSec || typeof body.resolution !== 'string' || !payload.mode) return null;
    const urls = projectFalMedia(payload, body, mediaSlots, mediaFields);
    if (!urls) return null;
    const projection = { mode: payload.mode, durationSec: body.duration, resolution: body.resolution, prompt: body.prompt, urls,
      promptCharacters: Array.from(body.prompt).length,
      aspectRatio: typeof body.aspect_ratio === 'string' ? body.aspect_ratio : null, referenceImageCount: payload.mode === 'ref2v' ? urls.length : 0 };
    return klingV4SandBasePlan(projection, Number.MAX_SAFE_INTEGER) ? projection : null;
  } catch {
    return null;
  }
}

export function klingV4SandBaseRequest(projection: FalBackedProjection, urls: string[], maximumUsd: number) {
  return buildFalBackedPinnedRequest(projection, urls, maximumUsd, KLING_V4_SANDBASE_MODEL, 'sandbase', 'sandbase/kling-v4.0');
}
