import { z } from 'zod';
import { CREATOR_FOCUS_DURATION, CREATOR_VIDEO_FOCUS_PROFILE } from '@/lib/toolbox/creator-tools';
import type { CreatorMediaFacts } from './creator-profiles';

const API = 'https://api.topazlabs.com/video';
const containers: Readonly<Record<string, string>> = { 'video/mp4': 'mp4', 'video/quicktime': 'mov' };
const requestIdSchema = z.string().uuid();
const submissionSchema = z.object({ requestId: requestIdSchema });
const statusSchema = z.object({ status: z.string(), download: z.object({ url: z.string().url().startsWith('https://') }).nullish() });

export const CREATOR_FOCUS_FIX_ID = CREATOR_VIDEO_FOCUS_PROFILE;
export const CREATOR_FOCUS_ENGINE = 'toolbox-focus-fix';
export const CREATOR_FOCUS_ENDPOINT = 'topaz-video-express';
export const CREATOR_FOCUS_MAX_BYTES = 100 * 1024 * 1024;
export const CREATOR_FOCUS_MAX_SECONDS = CREATOR_FOCUS_DURATION.max;
export const CREATOR_FOCUS_MAX_PIXELS = 3840 * 2160;

export function topazFocusCreditCostCents() {
  const cost = Number(process.env.CREATOR_FOCUS_FIX_CREDIT_COST_CENTS);
  return Number.isFinite(cost) && cost > 0 ? cost : null;
}

const focusFixPilotUserId = () => process.env.CREATOR_FOCUS_FIX_PILOT_USER_ID?.trim();
export const hasCreatorFocusFixPilot = () => Boolean(focusFixPilotUserId());

export function isCreatorFocusFixEnabled(userId?: string | null) {
  const pilotUserId = focusFixPilotUserId();
  const admitted = pilotUserId ? userId === pilotUserId : process.env.CREATOR_FOCUS_FIX_ENABLED === '1';
  return admitted && Boolean(process.env.TOPAZ_API_KEY?.trim())
    && topazFocusCreditCostCents() !== null;
}

function focusOutputBitrateKbps(width: number, height: number, durationSec: number) {
  const pixels = width * height;
  const targetKbps = pixels > 1920 * 1080 ? 48_000 : pixels > 1280 * 720 ? 16_000 : 8_000;
  // Leave room for container overhead and the separate original-audio mux under the 100 MiB media limit.
  const budgetKbps = Math.floor((85 * 1024 ** 2 * 8) / (durationSec * 1000));
  return Math.min(targetKbps, budgetKbps);
}

/** Published Proteus precision basis at source size. The account invoice is separate evidence. */
export function estimateTopazFocusCredits(facts: Pick<CreatorMediaFacts, 'width' | 'height' | 'fps' | 'mimeType' | 'durationSec' | 'frameCount'>) {
  const { width, height, fps, container } = validateTopazFocusSource(facts);
  const durationSec = facts.durationSec;
  if (!durationSec || !Number.isFinite(durationSec) || durationSec < 1 || durationSec > CREATOR_FOCUS_MAX_SECONDS) throw new Error('Unsupported Focus Fix duration.');
  const frameCount = facts.frameCount ?? Math.ceil(durationSec * fps);
  const bitrateKbps = focusOutputBitrateKbps(width, height, durationSec);
  const billedPixels = (Math.ceil(width / 4) * 4) * (Math.ceil(height / 4) * 4);
  const gigapixels = billedPixels * frameCount / 1024 ** 3;
  const outputGiB = bitrateKbps * 1000 * durationSec / (8 * 1024 ** 3);
  return { width, height, fps, container, credits: Math.ceil(2 * gigapixels + outputGiB), frameCount, bitrateKbps };
}

export function validateTopazFocusSource(facts: Pick<CreatorMediaFacts, 'width' | 'height' | 'fps' | 'mimeType'>) {
  const { width, height, fps, mimeType } = facts;
  if (!width || !height || !fps || !Number.isSafeInteger(width) || !Number.isSafeInteger(height)
    || Math.min(width, height) < 1 || Math.max(width, height) > 4096 || width * height > CREATOR_FOCUS_MAX_PIXELS
    || !Number.isFinite(fps) || fps <= 0 || fps > 60 || !Object.hasOwn(containers, mimeType)) {
    throw new Error('Choose an MP4 or MOV up to 4K and 60 fps.');
  }
  return { width, height, fps, container: containers[mimeType] };
}

export function buildTopazFocusRequest(facts: Pick<CreatorMediaFacts, 'width' | 'height' | 'fps' | 'mimeType' | 'durationSec' | 'frameCount'>, strength: 'normal' | 'strong', sourceUrl: string) {
  const { width, height, fps, container, bitrateKbps } = estimateTopazFocusCredits(facts);
  if (new URL(sourceUrl).protocol !== 'https:') throw new Error('A secure owned source is required.');
  return {
    source: { container, external: { provider: 's3', presignedUrl: sourceUrl } },
    filters: [{ model: 'prob-4', auto: 'Auto', focusFixLevel: strength === 'strong' ? 'Strong' : 'Normal' }],
    // The creator finalizer remuxes the original sound after validating video timing.
    output: { resolution: { width, height }, frameRate: fps, audioTransfer: 'None', videoEncoder: 'H264', videoBitrate: `${bitrateKbps}k`, container: 'mp4' },
  };
}

export async function submitTopazFocusOnce(input: ReturnType<typeof buildTopazFocusRequest>, fetcher = fetch, apiKey = process.env.TOPAZ_API_KEY?.trim()) {
  if (!apiKey) return { kind: 'rejected' } as const;
  try {
    const response = await fetcher(`${API}/express`, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30_000),
      headers: { 'X-API-Key': apiKey, 'Content-Type': 'application/json' }, body: JSON.stringify(input),
    });
    if (!response.ok) return { kind: [400, 401, 403, 404, 413, 422, 429].includes(response.status) ? 'rejected' : 'ambiguous' } as const;
    const parsed = submissionSchema.safeParse(await response.json());
    return parsed.success ? { kind: 'accepted', requestId: parsed.data.requestId } as const : { kind: 'ambiguous' } as const;
  } catch {
    return { kind: 'ambiguous' } as const;
  }
}

export async function readTopazFocusStatus(requestId: string, signal: AbortSignal, fetcher = fetch, apiKey = process.env.TOPAZ_API_KEY?.trim()) {
  if (!apiKey) throw new Error('Topaz is not configured.');
  const response = await fetcher(`${API}/${requestIdSchema.parse(requestId)}/status`, {
    method: 'GET', redirect: 'error', signal, headers: { 'X-API-Key': apiKey },
  });
  if (!response.ok) throw new Error('Unable to read Topaz status.');
  const status = statusSchema.parse(await response.json());
  if (['failed', 'canceled', 'cancelled'].includes(status.status.toLowerCase())) return { kind: 'failed' } as const;
  if (!['complete', 'completed'].includes(status.status.toLowerCase()) || !status.download) return { kind: 'pending' } as const;
  return { kind: 'complete', data: { video: { url: status.download.url } } } as const;
}
