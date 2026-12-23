'use client';
import { DEFAULT_MP3_SPEECH_KBPS } from '@/lib/audio-generation';
import { buildAudioCreationRequest, type AudioCreationDraft } from '@/lib/audio-creation';
import { useAudioSubmission } from './useAudioSubmission';

import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { useAudioCreationQuote } from './useAudioCreationQuote';
import { runAudioGenerate } from '@/lib/api';
import type {
  AudioIntensity,
  AudioLanguage,
  AudioLyria3Bpm,
  AudioLyria3Model,
  AudioMood,
  AudioPackId,
  AudioSeedAudioOutputFormat,
  AudioSeedAudioSampleRate,
  AudioSeedAudioVoice,
  AudioVoiceDelivery,
  AudioVoiceGender,
  AudioVoiceProfile,
} from '@/lib/audio-generation';
import { resolveUiErrorMessage } from '../_lib/audio-workspace-helpers';
import type {
  ActiveAudioJobState,
  AudioResultState,
  PendingAudioGeneration,
  SourceVideoState,
} from '../_lib/audio-workspace-types';
import type { AudioWorkspaceCopy } from '../copy';

interface UseAudioGenerationRunnerParams {
  activeJob: ActiveAudioJobState | null;
  canContinue?: () => boolean;
  canGenerate: boolean;
  userId: string | null;
  copy: AudioWorkspaceCopy;
  exportAudioFile: boolean;
  intensity: AudioIntensity;
  selection: AudioCreationDraft;
  stereo: boolean;
  language: AudioLanguage;
  locale: string;
  manualDurationSec: number;
  mood: AudioMood;
  musicBpm: AudioLyria3Bpm;
  musicEnabled: boolean;
  musicModel: AudioLyria3Model;
  onGeneratedJobId: (jobId: string) => void;
  pack: AudioPackId;
  prompt: string;
  requiresScript: boolean;
  script: string;
  seedAudioOutputFormat: AudioSeedAudioOutputFormat;
  seedAudioPitch: number;
  seedAudioSampleRate: AudioSeedAudioSampleRate;
  seedAudioSpeed: number;
  seedAudioVoice: AudioSeedAudioVoice;
  seedAudioVolume: number;
  setActiveJob: Dispatch<SetStateAction<ActiveAudioJobState | null>>;
  setNotice: Dispatch<SetStateAction<string | null>>;
  setPendingAudioGenerations: Dispatch<SetStateAction<PendingAudioGeneration[]>>;
  setResult: Dispatch<SetStateAction<AudioResultState | null>>;
  showExportToggle: boolean;
  showIntensity: boolean;
  showMood: boolean;
  showMusicBpm: boolean;
  showMusicModel: boolean;
  showMusicToggle: boolean;
  showSeedAudioVoice: boolean;
  showVoiceFields: boolean;
  sourceVideo: SourceVideoState | null;
  voiceDelivery: AudioVoiceDelivery;
  voiceGender: AudioVoiceGender;
  voiceProfile: AudioVoiceProfile;
  voiceSample: { url: string; name: string } | null;
}

export function useAudioGenerationRunner({
  activeJob,
  canContinue,
  canGenerate,
  userId,
  copy,
  exportAudioFile,
  intensity,
  selection, stereo, language,
  locale,
  manualDurationSec,
  mood,
  musicBpm,
  musicEnabled,
  musicModel,
  onGeneratedJobId,
  pack,
  prompt,
  requiresScript,
  script,
  seedAudioOutputFormat,
  seedAudioPitch,
  seedAudioSampleRate,
  seedAudioSpeed,
  seedAudioVoice,
  seedAudioVolume,
  setActiveJob,
  setNotice,
  setPendingAudioGenerations,
  setResult,
  showExportToggle,
  showIntensity,
  showMood,
  showMusicBpm,
  showMusicModel,
  showMusicToggle,
  showSeedAudioVoice,
  showVoiceFields,
  sourceVideo,
  voiceDelivery,
  voiceGender,
  voiceProfile,
  voiceSample,
}: UseAudioGenerationRunnerParams) {
  const voice = showVoiceFields ? buildAudioCreationRequest('voice', {
    ...selection, language, script, voice: showSeedAudioVoice ? seedAudioVoice : 'default', voiceGender, voiceDelivery, voiceProfile,
    outputFormat: seedAudioOutputFormat, sampleRate: seedAudioSampleRate, speed: seedAudioSpeed, volume: seedAudioVolume,
    pitch: seedAudioPitch, reference: voiceSample, referenceRequired: Boolean(voiceSample || selection.referenceRequired),
    voiceBitrateKbps: pack === 'cinematic_voice' ? DEFAULT_MP3_SPEECH_KBPS : selection.voiceBitrateKbps,
  }, locale) : {};
  const request = {
        ...voice,
        ...(stereo && (pack === 'cinematic' || pack === 'cinematic_voice') ? { soundModel: 'mirelo-2.1' as const } : {}),
        sourceVideoUrl: sourceVideo?.url ?? undefined,
        sourceJobId: sourceVideo?.jobId ?? undefined,
        pack,
        prompt: !showVoiceFields || pack === 'cinematic_voice' ? prompt.trim() || undefined : undefined,
        mood: showMood ? mood : undefined,
        intensity: showIntensity ? intensity : undefined,
        musicModel: showMusicModel ? musicModel : undefined,
        musicBpm: showMusicBpm ? musicBpm : undefined,
        script: requiresScript ? script.trim() : undefined,
        durationSec: pack === 'music_only' && !sourceVideo?.url ? manualDurationSec : undefined,
        musicEnabled: showMusicToggle ? musicEnabled : undefined,
        exportAudioFile: showExportToggle ? exportAudioFile : undefined,
        locale,
  };
  const owner = useRef(userId); owner.current = userId;
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const { quote, isCurrent, loading, error, retry } = useAudioCreationQuote(request, userId, canGenerate);
  const inFlight = useRef(new Set<string>());
  const submission = useAudioSubmission(userId, quote?.inputKey, activeJob);
  const generate = async () => {
    if (canContinue?.() === false || !isCurrent() || !userId || !canGenerate || !quote || quote.expiresAt <= Date.now() || submission.watching || inFlight.current.has(quote.inputKey)) return;
    inFlight.current.add(quote.inputKey);
    const startedAt = Date.now();
    const pendingId = `aud_pending_${crypto.randomUUID()}`;
    setPendingAudioGenerations((previous) => [
      {
        id: pendingId,
        label: (copy.modes as Partial<Record<AudioPackId, { label: string }>>)[pack]?.label ?? pack,
        startedAt: Date.now(),
      },
      ...previous,
    ]);
    setNotice(null);
    try {
      const attempt = submission.start(userId, quote.inputKey);
      const response = await runAudioGenerate({ ...request, submissionId: attempt.id, expectedQuote: {
        inputKey: quote.inputKey, totalCents: quote.pricing.totalCents,
        currency: quote.pricing.currency, expiresAt: quote.expiresAt,
      } }, { canContinue: () => canContinue?.() !== false && isCurrent() && quote.expiresAt > Date.now() });
      if (!alive.current || owner.current !== userId) return;
      submission.receive(attempt, response);
      const nextResult: AudioResultState = {
        jobId: response.jobId,
        videoUrl: response.videoUrl,
        audioUrl: response.audioUrl ?? null,
        thumbUrl: response.thumbUrl,
        outputKind: response.outputKind,
      };
      const statusMessage = response.status === 'completed' ? copy.messages.processing.complete
        : response.status === 'failed' ? copy.messages.generationFailed : copy.rail.statuses.running;
      setResult(nextResult);
      setActiveJob({
        startedAt,
        observation: { stage: response.status === 'pending' ? 'pending' : response.status },
        jobId: response.jobId,
        status: response.status,
        progress: response.progress,
        message: statusMessage,
        videoUrl: response.videoUrl,
        audioUrl: response.audioUrl ?? null,
        thumbUrl: response.thumbUrl,
        outputKind: response.outputKind,
      });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('jobs:status', {
            detail: {
              ok: true,
              jobId: response.jobId,
              status: response.status,
              progress: response.progress,
              videoUrl: response.videoUrl,
              audioUrl: response.audioUrl ?? null,
              thumbUrl: response.thumbUrl,
              pricing: response.pricing,
              finalPriceCents: response.pricing.totalCents,
              currency: response.pricing.currency,
              paymentStatus: response.paymentStatus,
              message: statusMessage,
            },
          })
        );
      }
      onGeneratedJobId(response.jobId);
      setNotice(response.status === 'completed' ? copy.messages.renderComplete
        : response.status === 'failed' ? copy.messages.generationFailed : null);
    } catch (error) {
      if (alive.current && owner.current === userId) setNotice(resolveUiErrorMessage(error, copy.messages.generationFailed));
    } finally {
      inFlight.current.delete(quote.inputKey);
      if (alive.current && owner.current === userId) setPendingAudioGenerations((previous) => previous.filter((entry) => entry.id !== pendingId));
    }
  };
  return { generate, quote, loading, error, retry, canSubmit: canGenerate && !submission.watching && Boolean(quote && !inFlight.current.has(quote.inputKey)) };
}
