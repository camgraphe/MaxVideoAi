import type { GeneratePayload } from '@/lib/fal-types';
import {
  HAPPYWAN_DEFAULT_DURATION_SEC, HAPPYWAN_PROMPT_MAX_CHARS, HAPPYWAN_PROVIDER_ASPECT_RATIOS, HAPPYWAN_RESOLUTIONS,
  getHappyWanMediaSlots, happyWanFalEndpoint, isHappyWanEngineId, isHappyWanMode, parseHappyWanOutputDuration,
} from '@/lib/happywan';

export function buildHappyWanFalRequest(payload: GeneratePayload): { model: string; requestBody: Record<string, unknown> } {
  const { engineId } = payload;
  const mode = payload.mode ?? 't2v';
  if (!isHappyWanEngineId(engineId) || !isHappyWanMode(mode)) throw new Error('Unsupported HappyWan mode.');

  const prompt = payload.prompt.trim();
  if (!prompt || prompt.length > HAPPYWAN_PROMPT_MAX_CHARS) throw new Error('HappyWan requires a prompt of up to 20,000 characters.');
  const resolution = payload.resolution ?? '1080p';
  if (!HAPPYWAN_RESOLUTIONS.some(value => value === resolution)) throw new Error('Unsupported HappyWan resolution.');
  const requestBody: Record<string, unknown> = { prompt, resolution, audio: payload.audio ?? true };

  if (mode !== 'v2v') {
    const option = payload.durationOption ?? payload.durationSec ?? HAPPYWAN_DEFAULT_DURATION_SEC;
    const duration = parseHappyWanOutputDuration(option);
    if (duration === undefined || (payload.durationSec !== undefined && payload.durationSec !== duration)) {
      throw new Error('HappyWan output duration must be a whole number between 2 and 45 seconds.');
    }
    requestBody.duration = duration;
  }
  if (mode === 't2v' || mode === 'i2v' || mode === 'ref2v') {
    const aspectRatio = payload.aspectRatio === 'auto' ? 'adaptive' : payload.aspectRatio ?? 'adaptive';
    if (!HAPPYWAN_PROVIDER_ASPECT_RATIOS.some(value => value === aspectRatio)) throw new Error('Unsupported HappyWan aspect ratio.');
    requestBody.aspect_ratio = aspectRatio;
  }

  const media = getHappyWanMediaSlots(mode, payload.inputs ?? []);
  if ('message' in media) throw new Error(media.message);
  for (const [field, urls] of media.slots) {
    requestBody[field] = field.startsWith('reference_') ? urls : urls[0];
  }
  return { model: happyWanFalEndpoint(engineId, mode), requestBody };
}
