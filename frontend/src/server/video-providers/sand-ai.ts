import { getKnownGenerationFailureMessage } from '@/lib/generation-failure-messages';
import { terminalGenerationFailureCode } from '@/lib/video-failure-codes';
import {
  MAGI_2_ASPECT_RATIOS, MAGI_2_ID, MAGI_2_PROMPT_LIMIT, MAGI_2_REFERENCE_LIMITS, MAGI_2_RESOLUTION,
  MAGI_2_SUPPLIER_CENTS_PER_SECOND, isMagi2Duration, isMagi2Mode,
} from '@/lib/magi-2';
import type { ProviderSubmitInput, VideoProviderAdapter } from './types';

export const SAND_AI_PROVIDER = 'sand_ai_direct';
const endpoint = 'https://api.sand.ai/compatible/ark/api/v3/contents/generations/tasks';

type ArkContent =
  | { type: 'text'; text: string }
  | { type: 'image_url'; role: 'first_frame' | 'last_frame' | 'reference_image'; image_url: { url: string } }
  | { type: 'video_url'; role: 'reference_video'; video_url: { url: string } }
  | { type: 'audio_url'; role: 'reference_audio'; audio_url: { url: string } };

export class SandAiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number | null,
    public readonly uncertain = false,
    public readonly requestId: string | null = null,
  ) {
    super(code);
    this.name = 'SandAiError';
  }
}

function invalidInput(): never {
  throw new SandAiError('MAGI_INVALID_INPUT', 400);
}

function httpsUrl(value: string | null | undefined): string {
  if (!value || value.length > 8192) return invalidInput();
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password && !url.hash) return value;
  } catch {
    // All media is sent as a resolved HTTPS URL, including signed uploads.
  }
  return invalidInput();
}

export function buildSandAiPayload(input: ProviderSubmitInput) {
  const { mode, durationSec, resolution, seed } = input;
  const ratio = input.aspectRatio ?? '16:9';
  const prompt = input.prompt.trim();
  if (input.engineId !== MAGI_2_ID || !isMagi2Mode(mode) || !isMagi2Duration(durationSec)
    || (resolution != null && resolution !== MAGI_2_RESOLUTION)
    || !MAGI_2_ASPECT_RATIOS.some((option) => option === ratio)
    || [...prompt].length > MAGI_2_PROMPT_LIMIT
    || (seed != null && (!Number.isInteger(seed) || seed < -1 || seed > 4294967295))) return invalidInput();

  const content: ArkContent[] = prompt ? [{ type: 'text', text: prompt }] : [];
  const images = input.referenceImageUrls ?? [];
  const videos = input.referenceVideoUrls ?? [];
  const audio = input.referenceAudioUrls ?? [];

  if (mode === 'i2v' || mode === 'fl2v') {
    if (images.length || videos.length || audio.length || (mode === 'i2v' && input.endImageUrl)) return invalidInput();
    content.push({ type: 'image_url', role: 'first_frame', image_url: { url: httpsUrl(input.imageUrl) } });
    if (mode === 'fl2v') content.push({ type: 'image_url', role: 'last_frame', image_url: { url: httpsUrl(input.endImageUrl) } });
  } else {
    if (!prompt || input.imageUrl || input.endImageUrl) return invalidInput();
    const referenceCount = images.length + videos.length + audio.length;
    if ((mode === 't2v' && referenceCount !== 0) || (mode !== 't2v' && referenceCount === 0)
      || (mode === 'v2v' && videos.length === 0)
      || images.length > MAGI_2_REFERENCE_LIMITS.image || videos.length > MAGI_2_REFERENCE_LIMITS.video
      || audio.length > MAGI_2_REFERENCE_LIMITS.audio) return invalidInput();
    for (const url of images) content.push({ type: 'image_url', role: 'reference_image', image_url: { url: httpsUrl(url) } });
    for (const url of videos) content.push({ type: 'video_url', role: 'reference_video', video_url: { url: httpsUrl(url) } });
    for (const url of audio) content.push({ type: 'audio_url', role: 'reference_audio', audio_url: { url: httpsUrl(url) } });
  }

  return {
    model: MAGI_2_ID,
    content,
    duration: durationSec,
    ratio,
    resolution: MAGI_2_RESOLUTION,
    generate_audio: input.audioEnabled !== false,
    ...(seed != null ? { seed } : {}),
  };
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function safeCode(value: unknown): string | null {
  return typeof value === 'string' && /^[a-z0-9_.-]{1,80}$/i.test(value) ? value : null;
}

function readId(value: unknown): string | null {
  return typeof value === 'string' && /^[1-9][0-9]{0,18}$/.test(value) ? value : null;
}

function normalizeTask(raw: unknown) {
  const task = record(raw);
  const providerJobId = readId(task.id);
  const rawStatus = task.status;
  const statuses = { queued: 'queued', running: 'running', succeeded: 'completed', failed: 'failed',
    cancelled: 'failed', expired: 'failed' } as const;
  if (!providerJobId || typeof rawStatus !== 'string' || !Object.hasOwn(statuses, rawStatus)) {
    throw new SandAiError('MAGI_INVALID_STATUS_RESPONSE', null);
  }
  const status = statuses[rawStatus as keyof typeof statuses];
  const errorCode = safeCode(record(task.error).code);
  const videoUrl = record(task.content).video_url;
  return {
    providerJobId, status, rawStatus,
    videoUrl: status === 'completed' && typeof videoUrl === 'string' ? videoUrl : null,
    message: status === 'failed' ? getKnownGenerationFailureMessage({
      failureCode: terminalGenerationFailureCode(errorCode), message: 'MAGI-2 could not complete this generation.',
    }) : null,
    errorCode,
    usage: null,
    raw: { id: providerJobId, status: rawStatus, errorCode },
  };
}

export function getSandAiAdapter(apiKey = process.env.SAND_API_KEY, fetchFn: typeof fetch = fetch): VideoProviderAdapter {
  const key = apiKey?.trim();
  if (!key) throw new SandAiError('MAGI_CREDENTIALS_MISSING', 503);

  async function request(url: string, method: 'GET' | 'POST', payload?: ReturnType<typeof buildSandAiPayload>) {
    const isSubmit = method === 'POST';
    let response: Response;
    try {
      response = await fetchFn(url, {
        method, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20_000),
        headers: { Authorization: `Bearer ${key}`, ...(payload ? { 'Content-Type': 'application/json' } : {}) },
        ...(payload ? { body: JSON.stringify(payload) } : {}),
      });
    } catch {
      throw new SandAiError('MAGI_NETWORK_ERROR', null, isSubmit);
    }
    const requestId = safeCode(response.headers.get('x-request-id'));
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const errorCode = safeCode(record(record(body).error).code) ?? 'MAGI_UPSTREAM_HTTP_ERROR';
      // Sand AI can acknowledge a task ID in a creation error. Poll that task instead of submitting another.
      const id = readId(record(record(body).details).generation_id) ?? readId(record(record(record(body).error).details).generation_id);
      if (isSubmit && id) return { id };
      throw new SandAiError(errorCode, response.status, isSubmit && response.status >= 500, requestId);
    }
    return body;
  }

  return {
    key: SAND_AI_PROVIDER,
    async submit(input) {
      const raw = await request(endpoint, 'POST', buildSandAiPayload(input));
      const providerJobId = readId(record(raw).id);
      if (!providerJobId) throw new SandAiError('MAGI_ACK_ID_MISSING', null, true);
      return { provider: SAND_AI_PROVIDER, providerJobId, providerModel: MAGI_2_ID, status: 'queued', raw: { id: providerJobId } };
    },
    async poll({ providerJobId }) {
      if (!readId(providerJobId)) return invalidInput();
      const task = normalizeTask(await request(`${endpoint}/${providerJobId}`, 'GET'));
      if (task.providerJobId !== providerJobId) throw new SandAiError('MAGI_STATUS_ID_MISMATCH', null);
      return task;
    },
    normalizeResult: normalizeTask,
    normalizeError(error) {
      const failure = error instanceof SandAiError ? error : new SandAiError('MAGI_UNEXPECTED_ERROR', null, true);
      return {
        provider: SAND_AI_PROVIDER, code: failure.code, status: failure.status, message: failure.message,
        errorClass: failure.uncertain ? 'submission_unknown' : 'provider_rejected',
        fallbackEligible: false, raw: { code: failure.code, requestId: failure.requestId },
      };
    },
    estimateCost({ engineId, durationSec }) {
      return {
        providerCostUnits: null,
        providerCostUsd: engineId === MAGI_2_ID && isMagi2Duration(durationSec) ? durationSec * MAGI_2_SUPPLIER_CENTS_PER_SECOND / 100 : null,
        source: 'sand_ai_public_standard',
      };
    },
  };
}
