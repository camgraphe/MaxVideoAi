import { inspectVoiceSample } from './voice-sample';
import { createHash } from 'node:crypto';
import type { PricingSnapshot } from '@maxvideoai/pricing';
import {
  AUDIO_SFX_MAX_PROMPT_LENGTH, AUDIO_SFX_MODEL_ID, AUDIO_VIDEO_SFX_MODEL_ID,
  getAudioPackConfig, type AudioGenerateRequestBody,
} from '@/lib/audio-generation';
import { computeCanonicalAudioBillingSnapshot } from '@/server/pricing/quote-billing';
import { createOwnedMediaReadUrl } from '@/server/owned-media-read-access';
import { inspectSourceVideo, resolveAudioAspectRatio } from './media';
import { loadSourceJob } from './audio-generate-jobs';
import { AudioGenerationError, resolveAudioRenderDuration, validateAudioGenerateRequest } from './audio-generate-validation';
import { isVideoBackedPack, readQuotedSoundDesignModel } from './audio-generate-snapshots';
import { isLyria4Configured } from './providers/gemini-lyria';
import { isGoogleVertexLyria3Configured } from './providers/google-vertex-lyria';
import type { ResolveServerPricingPolicyDependencies } from '@/server/pricing/resolve-pricing-policy';

export function assertAudioProviderConfigured(normalized: ReturnType<typeof validateAudioGenerateRequest>, env = process.env) {
  if (normalized.musicModel === 'lyria-4') {
    if (normalized.pack !== 'music_only' || !isLyria4Configured(env)) {
      throw new AudioGenerationError('Lyria 4 is currently unavailable.', { status: 503, code: 'audio_provider_unavailable' });
    }
    return;
  }
  const music = normalized.pack === 'music_only' || normalized.musicEnabled;
  if (music && normalized.musicModel !== 'lyria-3.5' && !isGoogleVertexLyria3Configured(env)) throw new AudioGenerationError('Lyria is currently unavailable.', { status: 503, code: 'audio_provider_unavailable' });
  if ((normalized.pack !== 'music_only' || normalized.musicModel === 'lyria-3.5') && !(env.FAL_API_KEY || env.FAL_KEY)) throw new AudioGenerationError('Audio provider is currently unavailable.', { status: 503, code: 'audio_provider_unavailable' });
}

export function audioQuoteInputKey(userId: string, normalized: unknown, durationSec: number, pricing?: PricingSnapshot) {
  const model = pricing ? readQuotedSoundDesignModel(pricing) : null;
  // Include the new supplier identity even when the rounded total still matches
  // a pre-migration quote. Legacy reservations keep their original input key.
  const soundDesign = model === AUDIO_SFX_MODEL_ID || model === AUDIO_VIDEO_SFX_MODEL_ID
    ? { soundDesignModel: model } : {};
  return createHash('sha256').update(JSON.stringify({ userId, normalized, durationSec, ...soundDesign })).digest('hex');
}

export function assertExpectedAudioQuote(expected: AudioGenerateRequestBody['expectedQuote'], actual: { inputKey: string; pricing: { totalCents: number; currency: string } }, now = Date.now()) {
  if (!expected) return; // Existing Studio and historical callers remain compatible; all prices are still computed on the server.
  if (expected.inputKey !== actual.inputKey || expected.totalCents !== actual.pricing.totalCents || expected.currency !== actual.pricing.currency || !Number.isFinite(expected.expiresAt) || expected.expiresAt <= now || expected.expiresAt > now + 120_000) {
    throw new AudioGenerationError('The audio quote changed. Review the current price.', { status: 409, code: 'audio_quote_stale' });
  }
}

export async function prepareAudioRun(body: AudioGenerateRequestBody, userId: string, dependencies: { pricingPolicy?: ResolveServerPricingPolicyDependencies; env?: NodeJS.ProcessEnv; inspectSourceVideo?: typeof inspectSourceVideo; inspectVoiceSample?: typeof inspectVoiceSample } = {}) {
  const normalized = validateAudioGenerateRequest(body);
  // New quotes enforce the provider limit. Accepted legacy snapshots still use
  // the shared normalization rules that were in effect when they were reserved.
  if (normalized.pack === 'sfx_only' && normalized.prompt && normalized.prompt.length > AUDIO_SFX_MAX_PROMPT_LENGTH) {
    throw new AudioGenerationError(`Audio prompt must be ${AUDIO_SFX_MAX_PROMPT_LENGTH} characters or fewer.`, {
      status: 400, code: 'prompt_too_long', field: 'prompt',
    });
  }
  const packConfig = getAudioPackConfig(normalized.pack);
  const sourceJob =
    normalized.sourceJobId
      ? await loadSourceJob(userId, normalized.sourceJobId)
      : null;

  if (normalized.sourceJobId && !sourceJob) {
    throw new AudioGenerationError('Source job not found.', {
      status: 404,
      code: 'source_job_not_found',
      field: 'sourceJobId',
    });
  }

  const sourceVideoUrl = normalized.sourceVideoUrl ?? sourceJob?.video_url ?? null;
  if (packConfig.requiresVideo && !sourceVideoUrl) {
    throw new AudioGenerationError('Source video is missing.', {
      status: 400,
      code: 'source_video_missing',
      field: 'sourceVideoUrl',
    });
  }

  const needsSourceProbe = Boolean(sourceVideoUrl) && (packConfig.requiresVideo || normalized.pack === 'music_only');
  // The read grant is transient; quote identity and persisted references keep the original.
  const sourceProbe = needsSourceProbe && sourceVideoUrl
    ? await (dependencies.inspectSourceVideo ?? inspectSourceVideo)(await createOwnedMediaReadUrl({ url: sourceVideoUrl, userId }))
    : null;
  const probedDurationSec = sourceProbe?.durationSec ?? null;
  const durationSec = resolveAudioRenderDuration({
    pack: normalized.pack,
    sourceVideoUrl,
    requiresVideo: packConfig.requiresVideo,
    probedDurationSec,
    requestedDurationSec: normalized.durationSec,
    script: normalized.script,
  });

  const aspectRatio =
    sourceJob?.aspect_ratio ??
    resolveAudioAspectRatio(sourceProbe?.width ?? null, sourceProbe?.height ?? null) ??
    (isVideoBackedPack(normalized.pack) ? '16:9' : null);
  const voiceSampleSeconds = normalized.voiceSampleUrl && normalized.voiceModel !== 'seed'
    ? await (dependencies.inspectVoiceSample ?? inspectVoiceSample)(normalized.voiceSampleUrl, userId) : undefined;
  const pricingSnapshot = await priceMeasuredAudio(normalized, durationSec, voiceSampleSeconds, dependencies.pricingPolicy);
  const inputKey = audioQuoteInputKey(userId, normalized, durationSec, pricingSnapshot);
  return { ...(voiceSampleSeconds ? { voiceSampleSeconds } : {}), normalized, packConfig, sourceJob, sourceVideoUrl, sourceProbe, durationSec, aspectRatio, pricingSnapshot, inputKey };
}

/** Price already measured inputs. Display-only alternatives never re-open the media. */
export function priceMeasuredAudio(
  normalized: ReturnType<typeof validateAudioGenerateRequest>, durationSec: number,
  voiceSampleSeconds?: number, pricingPolicy?: ResolveServerPricingPolicyDependencies,
) {
  return computeCanonicalAudioBillingSnapshot({
    pack: normalized.pack,
    durationSec,
    mood: normalized.mood ?? null,
    voiceMode: normalized.voiceMode,
    script: normalized.script,
    voiceModel: normalized.voiceModel,
    soundModel: normalized.soundModel,
    voiceSampleSeconds,
    musicModel: normalized.musicModel,
    musicBpm: normalized.musicBpm,
    musicEnabled: normalized.musicEnabled,
  }, { pricingPolicy });
}
