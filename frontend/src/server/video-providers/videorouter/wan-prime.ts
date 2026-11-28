import type { AlibabaVideoPayload } from '../alibaba-model-studio/types';
import { createPinnedVideoRouterClient, VideoRouterSubmitError, type PinnedVideoRequest } from './client';
import { findBotSmartProfile } from './wan-profiles';

export { VideoRouterSubmitError } from './client';

/** Called after the original owned media have been signed for provider transport. */
export function buildBotSmartWanRequest(payload: AlibabaVideoPayload, firstFrameAspectRatio?: string): PinnedVideoRequest {
  const { input, parameters } = payload;
  const media = input.media ?? [];
  const first = media.find(m => m.type === 'first_frame');
  const last = media.find(m => m.type === 'last_frame');
  const references = media.filter(m => m.type === 'reference_image');
  const mode = first ? 'i2v' : references.length ? 'ref2v' : 't2v';
  const engineId = payload.model === 'wan3.0-video-prime' ? 'wan-3-prime'
    : payload.model === 'wan3.0-video' ? 'wan-3' : '';
  const resolution = parameters.resolution.toLowerCase();
  const profile = findBotSmartProfile({
    engineId, mode, firstFrameAspectRatio, durationSec: parameters.duration, resolution, aspectRatio: parameters.ratio ?? null,
    images: references.length + Number(Boolean(first)), hasStartFrame: Boolean(first), hasEndFrame: Boolean(last),
    hasVideo: false, inputVideoSeconds: 0, hasDocument: false, hasAudioReference: false,
    hasUnpricedOptions: media.length !== references.length + Number(Boolean(first)) + Number(Boolean(last)) ||
      media.some(m => !m.url.startsWith('https://')),
    audioEnabled: parameters.audio, promptExpansionEnabled: parameters.prompt_extend,
    hasSeed: parameters.seed !== undefined, promptCharacters: input.prompt?.trim().length, ownedReferenceImages: true,
  });
  if (!profile || !input.prompt) throw new VideoRouterSubmitError('refused', 'UNSUPPORTED_PILOT_INPUT');
  return {
    hostModel: profile.hostModel, maximumUsd: profile.costMicros / 1e6,
    body: {
      model: profile.model, provider: { only: ['botsmart'], allow_fallbacks: false },
      duration_secs: parameters.duration, strict_duration: true, resolution,
      ...(!first ? { aspect_ratio: parameters.ratio } : {}),
      // BotSmart's verified native output has sound. A request for silence needs an honored switch.
      ...(parameters.audio === false ? { generate_audio: false } : {}),
      prompt_extend: parameters.prompt_extend, prompt: input.prompt,
      ...(first ? { start_image_url: first.url } : {}),
      ...(last ? { end_image_url: last.url } : {}),
      ...(references.length ? { input_references: references.map(m => ({ type: 'image_url', image_url: { url: m.url } })) } : {}),
    },
  };
}

export type WanSubmissionQuote = { firstFrameAspectRatio?: string; maximumMicros?: number | null };

export function createVideoRouterClient(key = process.env.VIDEOROUTER_API_KEY, fetcher = fetch) {
  const client = createPinnedVideoRouterClient(key, fetcher);
  return {
    getTask: client.getTask,
    async createVideo(payload: AlibabaVideoPayload, quote: WanSubmissionQuote = {}) {
      const request = buildBotSmartWanRequest(payload, quote.firstFrameAspectRatio);
      if (quote.maximumMicros != null) request.maximumUsd = Math.min(request.maximumUsd, quote.maximumMicros / 1e6);
      return client.createVideo(request);
    },
  };
}
