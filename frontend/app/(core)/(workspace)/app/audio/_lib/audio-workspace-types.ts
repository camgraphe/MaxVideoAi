import type { MediaReadAccess } from '@/lib/media-read-access';
import type { GenerationObservation } from '@/lib/generation-observation';
import type { AudioOutputKind } from '@/lib/audio-generation';

export type SourceVideoState = MediaReadAccess & {
  url: string;
  jobId?: string | null;
  thumbUrl?: string | null;
  durationSec?: number | null;
  aspectRatio?: string | null;
  label: string;
};

export type GeneratedSourceVideo = MediaReadAccess & {
  sourceOutputId?: string;
  sourceRevision?: string;
  ref?: import('@/lib/toolbox/contract').ToolAssetRef;
  jobId: string;
  url: string;
  thumbUrl: string | null;
  durationSec: number | null;
  aspectRatio: string | null;
  label: string;
  createdAt: string;
  hasAudio: boolean | null;
  width?: number | null;
  height?: number | null;
};

export type AudioJobSettingsSnapshot = {
  waveformPeaks?: number[];
  providers?: Record<string, unknown> | null;
  qwenVoice?: string | null;
  soundModel?: string | null;
  voiceMode?: string | null;
  voiceModel?: string | null;
  voiceBitrateKbps?: number | null;
  elevenVoiceId?: string | null;
  elevenStability?: number | null;
  elevenSimilarityBoost?: number | null;
  minimaxVoiceId?: string | null;
  lyrics?: string | null;
  measuredDurationSec?: number | null;
  requestedDurationSec?: number | null;
  pack?: string | null;
  prompt?: string | null;
  mood?: string | null;
  intensity?: string | null;
  musicModel?: string | null;
  musicBpm?: number | null;
  durationSec?: number | null;
  script?: string | null;
  musicEnabled?: boolean | null;
  exportAudioFile?: boolean | null;
  voiceGender?: string | null;
  voiceProfile?: string | null;
  voiceDelivery?: string | null;
  language?: string | null;
  seedAudioVoice?: string | null;
  seedAudioOutputFormat?: string | null;
  seedAudioSampleRate?: number | null;
  seedAudioSpeed?: number | null;
  seedAudioVolume?: number | null;
  seedAudioPitch?: number | null;
  outputKind?: AudioOutputKind | null;
  sourceJobId?: string | null;
  sourceVideoUrl?: string | null;
  refs?: {
    sourceVideoUrl?: string | null;
    voiceSampleUrl?: string | null;
  } | null;
};

export type AudioJobDetail = {
  paymentStatus?: string | null;
  failureCode?: string;
  /** null means the server could not authorize the original for reuse. */
  voiceSampleAccess?: MediaReadAccess | null;
  mediaFacts?: { source: 'probe'; durationSec: number } | null;
  createdAt?: string;
  ok?: boolean;
  error?: string;
  jobId: string;
  surface?: string;
  status?: 'pending' | 'running' | 'completed' | 'failed' | null;
  progress?: number | null;
  message?: string | null;
  videoUrl?: string | null;
  audioUrl?: string | null;
  thumbUrl?: string | null;
  aspectRatio?: string | null;
  engineLabel?: string | null;
  durationSec?: number | null;
  settingsSnapshot?: AudioJobSettingsSnapshot | null;
};

export type ActiveAudioJobState = {
  startedAt?: number;
  etaSeconds?: number | null;
  etaSource?: 'observed' | 'heuristic';
  jobId: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  observation?: GenerationObservation;
  progress: number;
  message: string | null;
  videoUrl: string | null;
  audioUrl: string | null;
  thumbUrl: string | null;
  outputKind: AudioOutputKind;
};

export type AudioResultState = {
  jobId: string;
  videoUrl: string | null;
  audioUrl: string | null;
  thumbUrl: string | null;
  outputKind: AudioOutputKind;
};

export type PendingAudioGeneration = {
  id: string;
  label: string;
  startedAt: number;
};
