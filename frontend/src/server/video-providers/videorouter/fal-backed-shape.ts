import type { GeneratePayload } from '@/lib/fal-types';
import { rankQuotedOffers } from '@/lib/video-purchase-decision';
import type { VideoProviderKey } from '../types';
import type { PinnedVideoRequest } from './client';
import { quoteVideoRouterFee } from './fees';

export type FalBackedShape = {
  mode: string;
  durationSec: number;
  resolution: string;
  aspectRatio?: string | null;
  referenceImageCount: number;
  referenceTokenBudget?: number;
  promptCharacters?: number;
};

export type FalBackedProjection = FalBackedShape & {
  /** References keep their submitted order. Frames are sorted by their named role. */
  urls: string[];
  prompt: string;
  promptExtend?: boolean;
};

const reviewedFields = new Set([
  'engineId', 'mode', 'prompt', 'durationSec', 'durationOption', 'aspectRatio', 'resolution', 'audio',
  'inputs', 'referenceImages', 'imageUrl', 'endImageUrl', 'jobId', 'localKey', 'idempotencyKey', 'submissionMode',
]);

export function hasReviewedFields(payload: GeneratePayload, additional: readonly string[] = []) {
  return (payload.audio == null || payload.audio === true) &&
    Object.entries(payload).every(([key, value]) => value == null || reviewedFields.has(key) || additional.includes(key));
}

export function matchesFalBackedShape(shape: FalBackedShape, minSeconds: number, maxSeconds: number, maxRefs: number, ratios: readonly string[]):
  shape is FalBackedShape & { mode: 't2v' | 'i2v' | 'ref2v' } {
  if (!Number.isInteger(shape.durationSec) || shape.durationSec < minSeconds || shape.durationSec > maxSeconds ||
      !Number.isInteger(shape.referenceImageCount)) return false;
  if (shape.mode === 'i2v') return shape.referenceImageCount === 0 && shape.aspectRatio == null;
  return ratios.includes(shape.aspectRatio ?? '') && (shape.mode === 't2v' && shape.referenceImageCount === 0 ||
    shape.mode === 'ref2v' && shape.referenceImageCount > 0 && shape.referenceImageCount <= maxRefs);
}

export function falBackedPlan(engineId: string, hostTariff: string, falTariff: string, hostSubtotalMicros: number,
  baselineMicros: number, ceilingMicros: number, promoCheckAt?: number, hostExclusion?: string) {
  const { costMicros, conditional } = quoteVideoRouterFee(hostSubtotalMicros, Math.min(ceilingMicros, baselineMicros - 1), promoCheckAt);
  const tariff = hostTariff + (conditional ? ' · 1.25% promotional fee requires an account quote' : ' · standard 2.5% fee');
  const plan = rankQuotedOffers<VideoProviderKey>([
    { provider: 'videorouter', tariff, costMicros, excluded: hostExclusion ?? (costMicros >= baselineMicros ? 'No saving against Fal for these settings' : null) },
    { provider: 'fal', tariff: falTariff, costMicros: baselineMicros, excluded: null },
  ], { ceilingMicros: Math.min(ceilingMicros, baselineMicros) });
  return { ...plan, baselineProvider: 'fal' as const, baselineMicros, engineId };
}

export function projectFalMedia(payload: GeneratePayload, body: Record<string, unknown>,
  slots: { references: readonly string[]; start: readonly string[]; end: readonly string[] },
  fields: { references: string; start: string }) {
  const inputs = payload.inputs ?? [];
  if (inputs.some(input => input.kind !== 'image' || !input.assetId?.trim() || input.dataUrl || !input.url?.trim().startsWith('https://'))) return null;
  const mode = payload.mode;
  if (mode === 'i2v') {
    const start = body[fields.start], end = body.end_image_url;
    if (typeof start !== 'string' || end != null && typeof end !== 'string' || inputs.length !== (end ? 2 : 1) ||
        payload.referenceImages?.length || payload.aspectRatio != null ||
        (payload.imageUrl != null && payload.imageUrl.trim() !== start) || (payload.endImageUrl != null && payload.endImageUrl.trim() !== end)) return null;
    const ownsSlot = (names: readonly string[], url: string) => inputs.some(input => names.includes(input.slotId ?? '') && input.url?.trim() === url);
    if (!ownsSlot(slots.start, start) || (typeof end === 'string' && !ownsSlot(slots.end, end))) return null;
    return typeof end === 'string' ? [start, end] : [start];
  }
  if (payload.imageUrl != null || payload.endImageUrl != null) return null;
  if (mode === 't2v') return !inputs.length && !payload.referenceImages?.length ? [] : null;
  const images = body[fields.references];
  if (mode !== 'ref2v' || !Array.isArray(images) || inputs.length !== images.length ||
      inputs.some((item, i) => !slots.references.includes(item.slotId ?? '') || item.url?.trim() !== images[i]) ||
      (payload.referenceImages != null && (payload.referenceImages.length !== images.length ||
        payload.referenceImages.some((url, i) => url.trim() !== images[i])))) return null;
  return images as string[];
}

export function buildFalBackedPinnedRequest(projection: FalBackedProjection, urls: string[], maximumUsd: number,
  model: string, host: string, hostModel: string): PinnedVideoRequest {
  if (urls.length !== projection.urls.length) throw new Error('Signed media count differs from the qualified request.');
  return { maximumUsd, hostModel, body: {
    model, provider: { only: [host], allow_fallbacks: false }, prompt: projection.prompt,
    duration_secs: projection.durationSec, strict_duration: true, resolution: projection.resolution,
    ...(projection.aspectRatio ? { aspect_ratio: projection.aspectRatio } : {}),
    ...(projection.promptExtend !== undefined ? { prompt_extend: projection.promptExtend } : {}),
    ...(projection.mode === 'i2v' ? { start_image_url: urls[0], ...(urls[1] ? { end_image_url: urls[1] } : {}) } : {}),
    ...(projection.mode === 'ref2v' ? { input_references: urls.map(url => ({ type: 'image_url', image_url: { url } })) } : {}),
  } };
}
