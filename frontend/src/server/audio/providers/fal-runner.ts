import { rememberResultId, voiceRejection } from './voice-rejection';
import { ApiError } from '@fal-ai/client';
import { getFalClient } from '@/lib/fal-client';
import { assertFalModelAllowed } from '@/lib/fal-model-policy';
import { FalQueueHttpError, postFalQueueOnce } from '@/lib/fal-queue-submit';
import { AudioProviderError, AudioProviderOutcomeUnknownError } from './error';
import { AUDIO_PROVIDER_ROSTER, AUDIO_PROVIDER_TIMEOUT_MS, ENABLE_AUDIO_PROVIDER_FALLBACK } from './roster';
import { findCustomVoiceId, findFileUrl } from './response';
import type {
  AudioPipelineRole,
  AudioProviderAttemptFailure,
  AudioProviderCandidate,
  AudioProviderResult,
  AudioProviderSubscribe,
} from './types';

export async function subscribeFalModel(model: string, input: Record<string, unknown>, signal?: AbortSignal) {
  assertFalModelAllowed(model);
  const { requestId } = await postFalQueueOnce(model, input, { signal }).catch(error => {
    if (error instanceof FalQueueHttpError && [400, 401, 403, 404, 422, 429].includes(error.status)) throw error;
    throw new AudioProviderOutcomeUnknownError();
  });
  const { queue } = getFalClient();
  const options = { requestId, abortSignal: signal };
  await queue.subscribeToStatus(model, { ...options, mode: 'polling' }).catch(() => {
    throw new AudioProviderOutcomeUnknownError();
  });
  try {
    return await queue.result(model, options);
  } catch (error) {
    if (error instanceof ApiError && [400, 422].includes(error.status)) {
      rememberResultId(error, requestId);
      throw error;
    }
    throw new AudioProviderOutcomeUnknownError();
  }
}

async function subscribeWithTimeout(
  role: AudioPipelineRole,
  model: string,
  input: Record<string, unknown>,
  subscribe: AudioProviderSubscribe,
  timeoutOverrideMs?: number
) {
  const timeoutMs = timeoutOverrideMs ?? AUDIO_PROVIDER_TIMEOUT_MS[role];
  const controller = new AbortController();
  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => {
      const error = new AudioProviderOutcomeUnknownError(`Provider timed out after ${Math.round(timeoutMs / 1000)}s.`);
      reject(error);
      controller.abort(error);
    }, timeoutMs);
  });

  try {
    return await Promise.race([subscribe(model, input, controller.signal), timeoutPromise]);
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }
  }
}

export async function runAudioRoleWithFallback(
  role: AudioPipelineRole,
  builder: (candidate: AudioProviderCandidate) => Record<string, unknown>,
  options?: {
    candidates?: AudioProviderCandidate[];
    subscribe?: AudioProviderSubscribe;
    timeoutMs?: number;
    readAudioUrl?: (data: unknown) => string | null;
  }
): Promise<AudioProviderResult> {
  const failures: AudioProviderAttemptFailure[] = [];
  const subscribe = options?.subscribe ?? subscribeFalModel;
  const roster = options?.candidates ?? AUDIO_PROVIDER_ROSTER[role];
  const candidates = ENABLE_AUDIO_PROVIDER_FALLBACK
    ? roster
    : roster.slice(0, 1);

  for (const candidate of candidates) {
    try {
      const result = await subscribeWithTimeout(role, candidate.model, builder(candidate), subscribe, options?.timeoutMs);
      const audioUrl = options?.readAudioUrl ? options.readAudioUrl(result.data) : findFileUrl(result.data, 'audio');
      const customVoiceId = findCustomVoiceId(result.data);
      if (!audioUrl && role !== 'voiceClone') {
        throw new Error('Provider returned no audio URL.');
      }
      if (!audioUrl && !customVoiceId) {
        throw new Error('Voice clone provider returned no audio preview or custom voice id.');
      }
      return {
        url: audioUrl ?? '',
        providerKey: candidate.key,
        providerLabel: candidate.label,
        model: candidate.model,
        requestId: result.requestId ?? null,
        customVoiceId,
        ...(result.data && typeof result.data === 'object' && 'timestamps' in result.data && Array.isArray(result.data.timestamps)
          ? { timestamps: result.data.timestamps } : {}),
      };
    } catch (error) {
      const rejection = role === 'tts' ? voiceRejection(error) : undefined;
      failures.push({
        ...(rejection ? { rejection } : {}),
        providerKey: candidate.key,
        model: candidate.model,
        message: rejection ? 'Voice request rejected.' : error instanceof Error ? error.message : 'Unknown provider failure',
      });
      if (error instanceof AudioProviderOutcomeUnknownError) throw new AudioProviderError(role, failures, true);
    }
  }

  throw new AudioProviderError(role, failures);
}
