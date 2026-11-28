import { unsupportedVideoInput, type VideoInputProfile } from '@/lib/video-routing/input-profile';
import { WAN_3_PROVIDER_ASPECT_RATIOS } from '@/config/fal-engines/wan-3-shared';
import { quoteVideoRouterFee } from './fees';
import type { PurchaseRequest } from '../purchase/types';

// Host-specific native tiers. https://videorouter.sh/video/alibaba/wan-3.0/botsmart
// https://videorouter.sh/video/alibaba/wan-3.0-prime/botsmart
const editions = {
  'wan-3': { model: 'wan-3.0', rates: { '480p': 22_100, '720p': 44_100, '1080p': 88_200 } },
  'wan-3-prime': { model: 'wan-3.0-prime', rates: { '480p': 39_700, '720p': 79_400, '1080p': 158_800 } },
};
const botSmartInputs: VideoInputProfile = {
  durations: [2, 30],
  resolutions: Object.keys(editions['wan-3'].rates),
  fixedRatios: ['16:9', '9:16'],
  automaticRatioModes: [],
  text: true,
  frames: 'first-and-last',
  referenceImages: 10,
  referenceVideo: false,
};

export function videoRouterWanExclusion(request: PurchaseRequest): string | null {
  if (!Object.hasOwn(editions, request.engineId)) return 'Wan edition unavailable on this route';
  // For image-to-video the host follows the original frame, without an aspect-ratio control.
  const inheritsFrame = request.mode === 'i2v';
  if (inheritsFrame && request.aspectRatio && !['auto', 'adaptive'].includes(request.aspectRatio) &&
      request.firstFrameAspectRatio !== request.aspectRatio) {
    return 'The owned start frame must have exactly the requested aspect ratio';
  }
  const unsupported = unsupportedVideoInput(request, inheritsFrame
    ? { ...botSmartInputs, fixedRatios: WAN_3_PROVIDER_ASPECT_RATIOS, automaticRatioModes: ['i2v'] }
    : botSmartInputs);
  if (unsupported) return unsupported;
  if (typeof request.audioEnabled !== 'boolean' || typeof request.promptExpansionEnabled !== 'boolean')
    return 'Resolved audio and prompt expansion choices are required';
  if (request.hasSeed !== false) return 'BotSmart has no verified seed control';
  const characters = request.promptCharacters ?? 0;
  if (!Number.isSafeInteger(characters) || characters < 1 || characters > 20_000)
    return 'A nonempty Wan prompt of up to 20,000 characters is required';
  if (request.images > 0 && request.ownedReferenceImages !== true)
    return 'All images must be owned by the account and readable by the provider';
  return null;
}

export function findBotSmartProfile(request: PurchaseRequest, maximumMicros = Number.MAX_SAFE_INTEGER, promoCheckAt?: number) {
  if (videoRouterWanExclusion(request)) return;
  const edition = editions[request.engineId as keyof typeof editions];
  const rate = edition.rates[request.resolution.toLowerCase() as keyof typeof edition.rates];
  return {
    model: 'alibaba/' + edition.model + '/botsmart',
    hostModel: 'botsmart/' + edition.model,
    ...quoteVideoRouterFee(request.durationSec * rate, maximumMicros, promoCheckAt),
  };
}

export function botSmartModelForWan(model: string) {
  if (model === 'wan3.0-video-prime') return 'alibaba/' + editions['wan-3-prime'].model + '/botsmart';
  if (model === 'wan3.0-video') return 'alibaba/' + editions['wan-3'].model + '/botsmart';
  return null;
}
