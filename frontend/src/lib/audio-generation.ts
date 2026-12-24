import type { PricingSnapshot } from '@maxvideoai/pricing';

export const AUDIO_SURFACE = 'audio' as const;
export const AUDIO_MIN_DURATION_SEC = 3;
export const AUDIO_MAX_DURATION_SEC = 184;
export const AUDIO_SFX_MAX_DURATION_SEC = 30;
export const AUDIO_SFX_MAX_PROMPT_LENGTH = 450;
export const AUDIO_SFX_MODEL_ID = 'elevenlabs/sound-effects/v3';
export const AUDIO_SFX_MODEL_LABEL = 'ElevenLabs SFX v3';
export const AUDIO_VIDEO_SFX_MODEL_ID = 'mirelo-ai/sfx2.0/video-to-audio';
export const AUDIO_VIDEO_SFX_MODEL_LABEL = 'Mirelo SFX 2.0';
export const AUDIO_VIDEO_SFX_SAMPLES = 1;
export const LEGACY_AUDIO_SFX_MODEL_ID = 'fal-ai/mmaudio-v2/text-to-audio';
export const LEGACY_AUDIO_VIDEO_SFX_MODEL_ID = 'mirelo-ai/sfx-v1.5/video-to-audio';
export const AUDIO_PROMPT_MAX_LENGTH = 2000;
export const AUDIO_SCRIPT_MAX_LENGTH = 5000;
export const AUDIO_VOICE_ESTIMATE_WORDS_PER_MINUTE = 150;
export const AUDIO_SEED_AUDIO_MODEL_ID = 'bytedance/seed-audio-1.0';
export const AUDIO_LYRIA3_CLIP_MODEL_ID = 'lyria-3-clip-preview';
export const AUDIO_LYRIA3_PRO_MODEL_ID = 'lyria-3-pro-preview';
export const AUDIO_LYRIA3_CLIP_MAX_DURATION_SEC = 30;
export const AUDIO_LYRIA3_PRO_MAX_DURATION_SEC = 184;
export const AUDIO_LYRIA3_MODEL_VALUES = ['clip', 'pro', 'lyria-3.5'] as const;
export type AudioLyria3Model = (typeof AUDIO_LYRIA3_MODEL_VALUES)[number];
export const AUDIO_MUSIC_MODEL_VALUES = [...AUDIO_LYRIA3_MODEL_VALUES, 'lyria-4'] as const;
export type AudioMusicModel = (typeof AUDIO_MUSIC_MODEL_VALUES)[number];
export type AudioQualityMusicModel = Extract<AudioMusicModel, 'lyria-3.5' | 'lyria-4'>;
export const DEFAULT_AUDIO_LYRIA3_MODEL: AudioLyria3Model = 'clip';
export const AUDIO_LYRIA3_BPM_VALUES = [70, 90, 110, 130, 150] as const;
export type AudioLyria3Bpm = (typeof AUDIO_LYRIA3_BPM_VALUES)[number];
export const DEFAULT_AUDIO_LYRIA3_BPM: AudioLyria3Bpm = 110;
export const AUDIO_LYRIA3_CLIP_DURATION_OPTIONS_SEC = [30] as const;
export const AUDIO_LYRIA3_PRO_DURATION_OPTIONS_SEC = [30, 45, 60, 90, 120, 180, 184] as const;
export const AUDIO_MUSIC_DURATION_OPTIONS_SEC = AUDIO_LYRIA3_PRO_DURATION_OPTIONS_SEC;
export const AUDIO_SFX_DURATION_OPTIONS_SEC = [3, 5, 8, 10, 15, 20, 30] as const;
export const AUDIO_AMBIENCE_DURATION_OPTIONS_SEC = [10, 15, 30, 45, 60, 90, 120, 180, 184] as const;

export const AUDIO_SEED_AUDIO_VOICE_VALUES = [
  'default',
  'vivi_mixed_en_zh_ja_es_id',
  'mindy_en_es_id_pt_zh',
  'kian_en_zh',
  'cedric_en_zh',
  'sophie_en_zh',
  'jean_en_zh',
  'magnus_en_zh',
  'mabel_en_zh',
  'nadia_en_zh',
  'opal_en_zh',
  'pearl_en_zh',
  'quentin_en_zh',
  'corinne_mixed_en_zh',
  'esther_mixed_en_zh',
  'lyla_mixed_en_zh',
  'tracy_es_zh',
  'sandy_es_mixed_en_zh',
  'felix_zh',
  'celeste_zh',
  'monkey_king_zh',
] as const;
export type AudioSeedAudioVoice = (typeof AUDIO_SEED_AUDIO_VOICE_VALUES)[number];

export const AUDIO_SEED_AUDIO_OUTPUT_FORMAT_VALUES = ['mp3', 'wav', 'pcm', 'ogg_opus'] as const;
export type AudioSeedAudioOutputFormat = (typeof AUDIO_SEED_AUDIO_OUTPUT_FORMAT_VALUES)[number];

export const AUDIO_SEED_AUDIO_SAMPLE_RATE_VALUES = [8000, 16000, 24000, 32000, 44100, 48000] as const;
export type AudioSeedAudioSampleRate = (typeof AUDIO_SEED_AUDIO_SAMPLE_RATE_VALUES)[number];

export const DEFAULT_SEED_AUDIO_VOICE: AudioSeedAudioVoice = 'default';
export const DEFAULT_SEED_AUDIO_OUTPUT_FORMAT: AudioSeedAudioOutputFormat = 'mp3';
export const DEFAULT_SEED_AUDIO_SAMPLE_RATE: AudioSeedAudioSampleRate = 24000;
export const DEFAULT_SEED_AUDIO_SPEED = 1;
export const DEFAULT_SEED_AUDIO_VOLUME = 1;
export const DEFAULT_SEED_AUDIO_PITCH = 0;
export const AUDIO_SEED_AUDIO_RANGE_CONSTRAINTS = {
  seedAudioSpeed: {min: 0.5,max: 2},
  seedAudioVolume: {min: 0.5,max: 2},
  seedAudioPitch: {min: -12,max: 12,integer: true},
} as const;
export const AUDIO_SEED_AUDIO_DECIMAL_PRECISION=2;

const AUDIO_PRICE_LYRIA3_CLIP_CENTS_PER_AUDIO = 4;
const AUDIO_PRICE_LYRIA3_PRO_CENTS_PER_AUDIO = 8;
// fal's permanent Mirelo rate starts on 2026-12-14. Customer quotes use that
// rate throughout the rollout, including during the supplier promotion.
const AUDIO_PRICE_MIRELO_SFX_CENTS_PER_SECOND = 1.5;
const AUDIO_PRICE_ELEVENLABS_SFX_CENTS_PER_SECOND = 0.2;
const AUDIO_PRICE_SEED_AUDIO_CENTS_PER_MINUTE = 18.75;

export const AUDIO_PACK_VALUES = ['music_only', 'voice_only', 'sfx_only', 'song', 'ambience_only', 'cinematic', 'cinematic_voice'] as const;
export type AudioPackId = (typeof AUDIO_PACK_VALUES)[number];

export const AUDIO_VOICE_MODELS = ['eleven-v4', 'eleven-v4-turbo', 'minimax-2.8-hd', 'minimax-2.8-turbo',
  'seed-1.5', 'qwen3-1.7b', 'seed', 'minimax'] as const;
export type AudioVoiceModel = typeof AUDIO_VOICE_MODELS[number];
export const AUDIO_QWEN_VOICES = ['Ryan', 'Aiden', 'Vivian', 'Serena', 'Uncle_Fu', 'Dylan', 'Eric', 'Ono_Anna', 'Sohee'] as const;
export const AUDIO_SMALL_SFX_MAX_DURATION_SEC = 120;
export const AUDIO_ACE_MIN_DURATION_SEC = 5;
export const AUDIO_SOUND_MODELS = ['minimax-music-3', 'ace-step', 'stable-audio-3', 'stable-audio-3-small-sfx', 'mirelo-2.1'] as const;
export type AudioSoundModel = typeof AUDIO_SOUND_MODELS[number];
export const AUDIO_SOUND_ROUTES = {
  'ace-step': { model: 'fal-ai/ace-step', key: 'ace_step', label: 'ACE-Step' },
  'stable-audio-3-small-sfx': { model: 'fal-ai/stable-audio-3/small/sfx/text-to-audio', key: 'stable_audio_3_small_sfx', label: 'Stable Audio 3 Small SFX' },
  'minimax-music-3': { model: 'minimax/music-3', key: 'minimax_music_3', label: 'MiniMax Music 3' },
  'stable-audio-3': { model: 'fal-ai/stable-audio-3/medium/text-to-audio', key: 'stable_audio_3', label: 'Stable Audio 3 Medium' },
  'mirelo-2.1': { model: 'mirelo-ai/sfx2.1/video-to-audio', key: 'mirelo_sfx_2_1', label: 'Mirelo SFX 2.1 Stereo' },
  'lyria-4': { model: 'lyria-4', key: 'gemini_lyria_4', label: 'Google Lyria 4' },
  'lyria-3.5': { model: 'google/lyria-3.5', key: 'lyria_3_5', label: 'Google Lyria 3.5' },
};
export const AUDIO_SEED_15 = 'bytedance/seed-audio-1.5/text-to-audio';
export const AUDIO_QWEN_CLONE = 'fal-ai/qwen-3-tts/clone-voice/1.7b';
export const AUDIO_CHARACTER_ROUTES = {
  'minimax-2.8-hd': { model: 'fal-ai/minimax/speech-2.8-hd', key: 'minimax_speech_2_8_hd', centsPerThousand: 10 },
  'minimax-2.8-turbo': { model: 'fal-ai/minimax/speech-2.8-turbo', key: 'minimax_speech_2_8_turbo', centsPerThousand: 6 },
  'eleven-v4-turbo': { model: 'elevenlabs/tts/eleven-v4-turbo', key: 'eleven_v4_turbo', centsPerThousand: 4 },
  'qwen3-1.7b': { model: 'fal-ai/qwen-3-tts/text-to-speech/1.7b', key: 'qwen3_tts_1_7b', centsPerThousand: 9 },
};
export const isElevenVoice = (model: unknown) => model === 'eleven-v4' || model === 'eleven-v4-turbo';
export const isMinimaxVoice = (model: unknown) => model === 'minimax' || model === 'minimax-2.8-hd' || model === 'minimax-2.8-turbo';
export const MP3_SPEECH_BITRATES_KBPS = [32, 64, 96, 128, 192, 256] as const;
export const DEFAULT_MP3_SPEECH_KBPS = 128;
/** Voice-only preserves the provider MP3. Cinematic modes have their own final mix encoder. */
export function voiceMp3Rates(model: unknown): readonly number[] {
  return isElevenVoice(model) ? [32, 64, 96, 128, 192] : isMinimaxVoice(model) ? [32, 64, 128, 256] : [];
}
// Fresh controls and explicit model changes share playable defaults. Direct API inputs remain strict.
export function voiceOutputForModel(model: AudioVoiceModel, format: unknown, rate: unknown) {
  const validFormat = AUDIO_SEED_AUDIO_OUTPUT_FORMAT_VALUES.find(value => value === format) ?? DEFAULT_SEED_AUDIO_OUTPUT_FORMAT;
  const outputFormat = model === 'seed-1.5' && validFormat === 'pcm' ? DEFAULT_SEED_AUDIO_OUTPUT_FORMAT : validFormat;
  const sampleRate = model === 'seed-1.5' && outputFormat === 'ogg_opus' ? 48000
    : AUDIO_SEED_AUDIO_SAMPLE_RATE_VALUES.find(value => value === rate) ?? DEFAULT_SEED_AUDIO_SAMPLE_RATE;
  return { outputFormat, sampleRate };
}

export const acceptsVoiceSample = (model: unknown) => model === 'seed' || model === 'seed-1.5' || model === 'qwen3-1.7b';
export const isAudioVoiceModel = (model: unknown): model is AudioVoiceModel => AUDIO_VOICE_MODELS.some(value => value === model);

export const AUDIO_VOICE_MODEL_LABELS: Record<AudioVoiceModel,string> = {
  'seed-1.5': 'Seed Audio 1.5', 'qwen3-1.7b': 'Qwen3 TTS 1.7B',
  'minimax-2.8-hd': 'MiniMax Speech 2.8 HD', 'minimax-2.8-turbo': 'MiniMax Speech 2.8 Turbo',
  'eleven-v4-turbo': 'Eleven v4 Turbo',
  seed: 'Seed Audio 1.0', minimax: 'MiniMax Speech-02 HD', 'eleven-v4': 'Eleven v4',
};
export const AUDIO_MINIMAX_VOICE_VALUES = ['English_FriendlyPerson', 'Wise_Woman'] as const;
export const AUDIO_MINIMAX_SPEECH_MODEL_ID = 'fal-ai/minimax/speech-02-hd';
export const AUDIO_SONG_MODEL_ID = 'fal-ai/minimax-music/v2.6';
export const AUDIO_AMBIENCE_MODEL_ID = 'fal-ai/stable-audio-25/text-to-audio';
export const AUDIO_LYRICS_MAX_LENGTH = 3500;

export type AudioPricingInput = {
  soundModel?: AudioSoundModel;
  voiceSampleSeconds?: number;
  voiceModel?: AudioVoiceModel | null;
  pack: AudioPackId;
  durationSec: number;
  voiceMode?: AudioVoiceMode | null;
  mood?: AudioMood | null;
  script?: string | null;
  musicModel?: AudioMusicModel | null;
  musicBpm?: number | null;
  musicEnabled?: boolean | null;
};

export const AUDIO_MOOD_VALUES = ['epic', 'tense', 'intimate', 'dark', 'dreamy', 'sci-fi', 'documentary'] as const;
export type AudioMood = (typeof AUDIO_MOOD_VALUES)[number];

export const AUDIO_INTENSITY_VALUES = ['subtle', 'standard', 'intense'] as const;
export type AudioIntensity = (typeof AUDIO_INTENSITY_VALUES)[number];

export const AUDIO_VOICE_MODE_VALUES = ['standard', 'clone'] as const;
export type AudioVoiceMode = (typeof AUDIO_VOICE_MODE_VALUES)[number];

export const AUDIO_VOICE_PROFILE_VALUES = ['balanced', 'warm', 'bright', 'deep'] as const;
export type AudioVoiceProfile = (typeof AUDIO_VOICE_PROFILE_VALUES)[number];

export const AUDIO_VOICE_GENDER_VALUES = ['female', 'male', 'neutral'] as const;
export type AudioVoiceGender = (typeof AUDIO_VOICE_GENDER_VALUES)[number];

export const AUDIO_VOICE_DELIVERY_VALUES = ['natural', 'cinematic', 'trailer', 'intimate'] as const;
export type AudioVoiceDelivery = (typeof AUDIO_VOICE_DELIVERY_VALUES)[number];

export const AUDIO_LANGUAGE_VALUES = ['auto', 'english', 'french', 'spanish', 'german'] as const;
export type AudioLanguage = (typeof AUDIO_LANGUAGE_VALUES)[number];

export const AUDIO_OUTPUT_KIND_VALUES = ['audio', 'video', 'both'] as const;
export type AudioOutputKind = (typeof AUDIO_OUTPUT_KIND_VALUES)[number];

type AudioPackConfig = {
  engineId: string;
  billingProductKey: string;
  label: string;
  description: string;
  includesVoice: boolean;
  audioOnly: boolean;
  requiresVideo: boolean;
  requiresMood: boolean;
  requiresScript: boolean;
  supportsMusicToggle: boolean;
  supportsAudioExport: boolean;
  defaultMusicEnabled: boolean;
};

const AUDIO_PACK_CONFIG: Record<AudioPackId, AudioPackConfig> = {
  song: {
    engineId: 'audio-song', billingProductKey: 'audio-music-only', label: 'Song',
    description: 'Sung lyrics and musical arrangement.', includesVoice: false, audioOnly: true,
    requiresVideo: false, requiresMood: false, requiresScript: false,
    supportsMusicToggle: false, supportsAudioExport: false, defaultMusicEnabled: false,
  },
  ambience_only: {
    engineId: 'audio-ambience', billingProductKey: 'audio-music-only', label: 'Ambience',
    description: 'Continuous environmental sound.', includesVoice: false, audioOnly: true,
    requiresVideo: false, requiresMood: false, requiresScript: false,
    supportsMusicToggle: false, supportsAudioExport: false, defaultMusicEnabled: false,
  },
  music_only: {
    engineId: 'audio-music-only',
    billingProductKey: 'audio-music-only',
    label: 'Music Only',
    description: 'Ambient or cinematic music bed as a standalone audio file.',
    includesVoice: false,
    audioOnly: true,
    requiresVideo: false,
    requiresMood: true,
    requiresScript: false,
    supportsMusicToggle: false,
    supportsAudioExport: false,
    defaultMusicEnabled: true,
  },
  voice_only: {
    engineId: 'audio-voice-only',
    billingProductKey: 'audio-voice-only',
    label: 'Voice Over',
    description: 'Narration or dialogue as a standalone audio file, with a preset or a voice reference.',
    includesVoice: true,
    audioOnly: true,
    requiresVideo: false,
    requiresMood: false,
    requiresScript: true,
    supportsMusicToggle: false,
    supportsAudioExport: false,
    defaultMusicEnabled: false,
  },
  sfx_only: {
    engineId: 'audio-sfx-only',
    billingProductKey: 'audio-sfx-only',
    label: 'SFX Only',
    description: 'Standalone sound effects and ambience from a text prompt.',
    includesVoice: false,
    audioOnly: true,
    requiresVideo: false,
    requiresMood: false,
    requiresScript: false,
    supportsMusicToggle: false,
    supportsAudioExport: false,
    defaultMusicEnabled: false,
  },
  cinematic: {
    engineId: 'audio-cinematic',
    billingProductKey: 'audio-cinematic',
    label: 'Cinematic Audio',
    description: 'Synced sound design, ambient layers, and a cinematic music bed.',
    includesVoice: false,
    audioOnly: false,
    requiresVideo: true,
    requiresMood: true,
    requiresScript: false,
    supportsMusicToggle: true,
    supportsAudioExport: true,
    defaultMusicEnabled: true,
  },
  cinematic_voice: {
    engineId: 'audio-cinematic-voice',
    billingProductKey: 'audio-cinematic-voice',
    label: 'Cinematic + Voice',
    description: 'Cinematic sound design and music, plus narration or dialogue.',
    includesVoice: true,
    audioOnly: false,
    requiresVideo: true,
    requiresMood: true,
    requiresScript: true,
    supportsMusicToggle: true,
    supportsAudioExport: true,
    defaultMusicEnabled: true,
  },
};

export type AudioGenerateRequestBody = {
  soundModel?: AudioSoundModel;
  qwenVoice?: string;
  voiceModel?: AudioVoiceModel;
  elevenVoiceId?: string;
  voiceBitrateKbps?: number;
  elevenStability?: number;
  elevenSimilarityBoost?: number;
  minimaxVoiceId?: string;
  lyrics?: string;
  submissionId?: string;
  expectedQuote?: { inputKey: string; totalCents: number; currency: string; expiresAt: number };
  sourceVideoUrl?: string;
  sourceJobId?: string;
  pack?: string;
  prompt?: string;
  mood?: string;
  intensity?: string;
  musicModel?: string;
  musicBpm?: number | string;
  script?: string;
  voiceSampleUrl?: string;
  voiceGender?: string;
  voiceProfile?: string;
  voiceDelivery?: string;
  language?: string;
  seedAudioVoice?: string;
  seedAudioOutputFormat?: string;
  seedAudioSampleRate?: number | string;
  seedAudioSpeed?: number | string;
  seedAudioVolume?: number | string;
  seedAudioPitch?: number | string;
  durationSec?: number;
  musicEnabled?: boolean;
  exportAudioFile?: boolean;
  locale?: string;
};

export const AUDIO_CINEMATIC_MAX_DURATION_SEC = 10;

export type AudioGenerateResponse = {
  waveformPeaks?: number[];
  ok: true;
  jobId: string;
  videoUrl: string | null;
  audioUrl?: string | null;
  thumbUrl: string | null;
  outputKind: AudioOutputKind;
  status: 'pending' | 'completed' | 'failed';
  progress: number;
  durationSec?: number | null;
  requestedDurationSec?: number | null;
  mediaFacts?: { source: 'probe'; durationSec: number } | null;
  providers?: Record<string, unknown>;
  pricing: PricingSnapshot;
  paymentStatus: string;
  failureCode?: string;
  sourceJobId?: string | null;
};

export function getAudioPackConfig(pack: AudioPackId): AudioPackConfig {
  return AUDIO_PACK_CONFIG[pack];
}

export function coerceAudioPackId(value: unknown): AudioPackId | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return AUDIO_PACK_VALUES.find((entry) => entry === normalized) ?? null;
}

export function coerceAudioMood(value: unknown): AudioMood | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return AUDIO_MOOD_VALUES.find((entry) => entry === normalized) ?? null;
}

export function coerceAudioIntensity(value: unknown): AudioIntensity | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return AUDIO_INTENSITY_VALUES.find((entry) => entry === normalized) ?? null;
}

export function coerceAudioLyria3Model(value: unknown): AudioLyria3Model | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return AUDIO_LYRIA3_MODEL_VALUES.find((entry) => entry === normalized) ?? null;
}

export function coerceAudioMusicModel(value: unknown): AudioMusicModel | null {
  const id = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return AUDIO_MUSIC_MODEL_VALUES.find(entry => entry === id) ?? null;
}

export function coerceAudioLyria3Bpm(value: unknown): AudioLyria3Bpm | null {
  const numeric = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value.trim()) : NaN;
  if (!Number.isFinite(numeric)) return null;
  return AUDIO_LYRIA3_BPM_VALUES.find((entry) => entry === Math.round(numeric)) ?? null;
}

export function coerceAudioVoiceMode(value: unknown): AudioVoiceMode | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return AUDIO_VOICE_MODE_VALUES.find((entry) => entry === normalized) ?? null;
}

export function coerceAudioVoiceProfile(value: unknown): AudioVoiceProfile | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return AUDIO_VOICE_PROFILE_VALUES.find((entry) => entry === normalized) ?? null;
}

export function coerceAudioVoiceGender(value: unknown): AudioVoiceGender | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return AUDIO_VOICE_GENDER_VALUES.find((entry) => entry === normalized) ?? null;
}

export function coerceAudioVoiceDelivery(value: unknown): AudioVoiceDelivery | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return AUDIO_VOICE_DELIVERY_VALUES.find((entry) => entry === normalized) ?? null;
}

export function coerceAudioLanguage(value: unknown): AudioLanguage | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return AUDIO_LANGUAGE_VALUES.find((entry) => entry === normalized) ?? null;
}

export function coerceSeedAudioVoice(value: unknown): AudioSeedAudioVoice | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  return AUDIO_SEED_AUDIO_VOICE_VALUES.find((entry) => entry === normalized) ?? null;
}

export function coerceSeedAudioOutputFormat(value: unknown): AudioSeedAudioOutputFormat | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return AUDIO_SEED_AUDIO_OUTPUT_FORMAT_VALUES.find((entry) => entry === normalized) ?? null;
}

export function coerceSeedAudioSampleRate(value: unknown): AudioSeedAudioSampleRate | null {
  const numeric = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value.trim()) : NaN;
  if (!Number.isFinite(numeric)) return null;
  return AUDIO_SEED_AUDIO_SAMPLE_RATE_VALUES.find((entry) => entry === Math.round(numeric)) ?? null;
}

export function resolveAudioVoiceMode(input: { pack: AudioPackId; voiceSampleUrl?: string | null }): AudioVoiceMode | null {
  if (!getAudioPackConfig(input.pack).includesVoice) return null;
  return input.voiceSampleUrl ? 'clone' : 'standard';
}

export function resolveAudioOutputKind(input: {
  pack: AudioPackId;
  exportAudioFile?: boolean | null;
}): AudioOutputKind {
  const config = getAudioPackConfig(input.pack);
  if (config.audioOnly) return 'audio';
  return input.exportAudioFile ? 'both' : 'video';
}

export function estimateVoiceScriptDurationSec(script: string): number {
  const words = script
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  if (!words) return AUDIO_MIN_DURATION_SEC;
  const estimatedSeconds = Math.round((words / AUDIO_VOICE_ESTIMATE_WORDS_PER_MINUTE) * 60);
  return normalizeAudioDuration(estimatedSeconds);
}

function countAudioBillingCharacters(script?: string | null, fallbackDurationSec?: number | null): number {
  const characterCount = Array.from(script?.trim() ?? '').length;
  if (characterCount > 0) return characterCount;
  if (typeof fallbackDurationSec === 'number' && Number.isFinite(fallbackDurationSec) && fallbackDurationSec > 0) {
    return Math.max(1, Math.round((fallbackDurationSec / 60) * AUDIO_VOICE_ESTIMATE_WORDS_PER_MINUTE * 6));
  }
  return 1;
}

function resolveLyria3ModelForPricing(durationSec: number, musicModel?: AudioMusicModel | null): AudioMusicModel {
  if (musicModel) return musicModel;
  return durationSec <= AUDIO_LYRIA3_CLIP_MAX_DURATION_SEC ? 'clip' : 'pro';
}

function buildMusicVendorCostComponent(input: { durationSec: number; musicModel?: AudioMusicModel | null }) {
  if (input.musicModel === 'lyria-4') {
    const { label, model } = AUDIO_SOUND_ROUTES['lyria-4'];
    return { type: 'music_gemini_lyria_4', label, model, unit: 'audio', amountCents: 10 };
  }
  if (input.musicModel === 'lyria-3.5') {
    const { label, model } = AUDIO_SOUND_ROUTES['lyria-3.5'];
    return { type: 'music_lyria_3_5', label, model, unit: 'audio', amountCents: 10 };
  }
  if (resolveLyria3ModelForPricing(input.durationSec, input.musicModel) === 'clip') {
    return {
      type: 'music_google_lyria3_clip',
      label: 'Google Lyria 3 Clip',
      model: AUDIO_LYRIA3_CLIP_MODEL_ID,
      unit: '30_sec_clip',
      amountCents: AUDIO_PRICE_LYRIA3_CLIP_CENTS_PER_AUDIO,
    };
  }
  return {
    type: 'music_google_lyria3_pro',
    label: 'Google Lyria 3 Pro',
    model: AUDIO_LYRIA3_PRO_MODEL_ID,
    unit: 'song',
    amountCents: AUDIO_PRICE_LYRIA3_PRO_CENTS_PER_AUDIO,
  };
}

function buildVoiceVendorCostComponent(durationSec: number, script?: string | null, voiceModel?: AudioVoiceModel | null, wholeCentEstimate = false) {
  if (voiceModel === 'seed-1.5') {
    const units = normalizeAudioDuration(durationSec) / 60;
    return { type: 'voice_seed_audio_1_5', label: AUDIO_VOICE_MODEL_LABELS[voiceModel], model: AUDIO_SEED_15, unit: 'minute', units, amountCents: units * 15 };
  }
  if (voiceModel && Object.hasOwn(AUDIO_CHARACTER_ROUTES, voiceModel)) {
    const route = AUDIO_CHARACTER_ROUTES[voiceModel as keyof typeof AUDIO_CHARACTER_ROUTES];
    const units = Array.from(script?.trim() ?? '').length;
    return { type: 'voice_' + route.key, label: AUDIO_VOICE_MODEL_LABELS[voiceModel], model: route.model,
      unit: 'character', units, amountCents: units * route.centsPerThousand / 1000 };
  }
  if (voiceModel === 'eleven-v4') {
    const characters = Array.from(script?.trim() ?? '').length;
    return { type: 'voice_eleven_v4', label: AUDIO_VOICE_MODEL_LABELS['eleven-v4'], model: 'elevenlabs/tts/eleven-v4',
      unit: 'character', units: characters, amountCents: characters * 0.008 };
  }
  if (voiceModel === 'minimax') {
    const characters = Array.from(script?.trim() ?? '').length;
    return { type: 'voice_minimax_speech_02_hd', label: AUDIO_VOICE_MODEL_LABELS.minimax, model: AUDIO_MINIMAX_SPEECH_MODEL_ID,
      unit: 'character', units: characters, amountCents: characters * 0.01 };
  }
  const exactMinutes = normalizeAudioDuration(durationSec) / 60;
  const billedMinutes = Number(exactMinutes.toFixed(2));
  return {
    type: 'voice_seed_audio_1_0',
    label: AUDIO_VOICE_MODEL_LABELS.seed,
    model: AUDIO_SEED_AUDIO_MODEL_ID,
    unit: 'minute',
    units: wholeCentEstimate ? billedMinutes : exactMinutes,
    amountCents: wholeCentEstimate ? Math.max(1, Math.ceil(exactMinutes * AUDIO_PRICE_SEED_AUDIO_CENTS_PER_MINUTE - 1e-9)) : exactMinutes * AUDIO_PRICE_SEED_AUDIO_CENTS_PER_MINUTE,
  };
}

function buildAudioVendorCostComponents(input: {
  wholeCentEstimate?: boolean;
  historicalSoundDesign?: boolean;
  soundModel?: AudioSoundModel;
  voiceSampleSeconds?: number;
  voiceModel?: AudioVoiceModel | null;
  pack: AudioPackId;
  durationSec: number;
  voiceMode?: AudioVoiceMode | null;
  script?: string | null;
  musicModel?: AudioMusicModel | null;
  musicEnabled?: boolean | null;
}) {
  if (input.soundModel === 'minimax-music-3') {
    const { label, model } = AUDIO_SOUND_ROUTES[input.soundModel];
    return [{ type: 'music_minimax_3', label, model, unit: 'sec', units: input.durationSec, amountCents: input.durationSec * 0.2 }];
  }
  if (input.soundModel === 'ace-step') {
    const { label, model } = AUDIO_SOUND_ROUTES[input.soundModel];
    return [{ type: 'music_ace_step', label, model, unit: 'sec', units: input.durationSec, amountCents: input.durationSec * 0.02 }];
  }
  if (input.soundModel === 'stable-audio-3' || input.soundModel === 'stable-audio-3-small-sfx') {
    const { label, model, key } = AUDIO_SOUND_ROUTES[input.soundModel];
    const role = input.pack === 'sfx_only' ? 'sound_design_' : 'ambience_';
    return [{ type: role + key, label, model, unit: 'audio', amountCents: input.soundModel === 'stable-audio-3' ? 3.76 : 2.06 }];
  }
  if (input.pack === 'song') return [{ type: 'music_minimax_2_6', label: 'MiniMax Music 2.6', model: AUDIO_SONG_MODEL_ID, unit: 'audio', amountCents: 15 }];
  if (input.pack === 'ambience_only') return [{ type: 'ambience_stable_audio_25', label: 'Stable Audio 2.5', model: AUDIO_AMBIENCE_MODEL_ID, unit: 'audio', amountCents: 20 }];
  const config = getAudioPackConfig(input.pack);
  const durationSec = normalizeAudioDuration(input.durationSec);
  const components: Array<{
    type: string;
    label: string;
    model: string;
    unit: string;
    units?: number;
    amountCents: number;
  }> = [];

  if (input.pack === 'sfx_only') {
    components.push({
      type: input.historicalSoundDesign ? 'sound_design_mmaudio_v2_text' : 'sound_design_elevenlabs_sfx_v3',
      label: input.historicalSoundDesign ? 'MMAudio V2' : AUDIO_SFX_MODEL_LABEL,
      model: input.historicalSoundDesign ? LEGACY_AUDIO_SFX_MODEL_ID : AUDIO_SFX_MODEL_ID,
      unit: 'sec',
      units: durationSec,
      amountCents: durationSec * (input.historicalSoundDesign ? 0.1 : AUDIO_PRICE_ELEVENLABS_SFX_CENTS_PER_SECOND),
    });
  }
  if (input.pack === 'cinematic' || input.pack === 'cinematic_voice') {
    if (input.soundModel === 'mirelo-2.1') {
      const { label, model } = AUDIO_SOUND_ROUTES[input.soundModel];
      components.push({ type: 'sound_design_mirelo_sfx_2_1', label, model, unit: 'sec', units: durationSec, amountCents: durationSec * 2 });
    } else {
      const units = input.historicalSoundDesign ? durationSec : durationSec * AUDIO_VIDEO_SFX_SAMPLES;
      components.push({
        type: input.historicalSoundDesign ? 'sound_design_mirelo_sfx_v1_5' : 'sound_design_mirelo_sfx_2_0',
        label: input.historicalSoundDesign ? 'Mirelo SFX V1.5' : AUDIO_VIDEO_SFX_MODEL_LABEL,
        model: input.historicalSoundDesign ? LEGACY_AUDIO_VIDEO_SFX_MODEL_ID : AUDIO_VIDEO_SFX_MODEL_ID,
        unit: 'sec',
        units,
        amountCents: units * (input.historicalSoundDesign ? 1 : AUDIO_PRICE_MIRELO_SFX_CENTS_PER_SECOND),
      });
    }
  }
  const shouldPriceMusic =
    input.pack === 'music_only' ||
    ((input.pack === 'cinematic' || input.pack === 'cinematic_voice') && (input.musicEnabled ?? config.defaultMusicEnabled));
  if (shouldPriceMusic) {
    components.push(buildMusicVendorCostComponent({
      durationSec,
      musicModel: input.musicModel,
    }));
  }

  if (config.includesVoice) {
    if (input.voiceModel === 'qwen3-1.7b' && input.voiceMode === 'clone') {
      const seconds = input.voiceSampleSeconds;
      if (!seconds || !Number.isFinite(seconds) || seconds < 2 || seconds > 30) throw new Error('Missing measured voice sample.');
      components.push({ type: 'voice_qwen_embedding', label: 'Qwen3 voice encoding', model: AUDIO_QWEN_CLONE,
        unit: 'minute', units: seconds / 60, amountCents: seconds / 60 * 0.08 });
    }
    // Both Seed versions synthesize the full line before the mix is trimmed.
    // Duration-only estimates and historical audits have no new line to price.
    const timeBasedVoice = !input.voiceModel || input.voiceModel === 'seed' || input.voiceModel === 'seed-1.5';
    const speechSeconds = input.pack === 'cinematic_voice' && timeBasedVoice && input.script?.trim() && !input.wholeCentEstimate
      ? estimateVoiceScriptDurationSec(input.script) : durationSec;
    components.push(buildVoiceVendorCostComponent(speechSeconds, input.script, input.voiceModel, input.wholeCentEstimate));
  }

  return components.length ? components : [buildMusicVendorCostComponent({
    durationSec,
    musicModel: input.musicModel,
  })];
}

export function buildAudioVendorCostFacts(input: {
  /** Reproduce historical pre-2026-09-08 vendor estimates for frozen audits only. */
  wholeCentEstimate?: boolean;
  /** Keep frozen audits on the provider rates that applied to those scenarios. */
  historicalSoundDesign?: boolean;
  soundModel?: AudioSoundModel;
  voiceSampleSeconds?: number;
  voiceModel?: AudioVoiceModel | null;
  pack: AudioPackId;
  durationSec: number;
  voiceMode?: AudioVoiceMode | null;
  script?: string | null;
  musicModel?: AudioMusicModel | null;
  musicEnabled?: boolean | null;
}) {
  if (input.pack === 'sfx_only' && (!Number.isFinite(input.durationSec) || input.durationSec < AUDIO_MIN_DURATION_SEC || input.durationSec > AUDIO_SFX_MAX_DURATION_SEC)) {
    throw new Error('Standalone SFX duration must be between 3 and 30 seconds.');
  }
  const durationSec = normalizeAudioDuration(input.durationSec);
  const components = buildAudioVendorCostComponents({
    ...input,
    durationSec,
  });
  return {
    durationSec,
    components,
    vendorSubtotalCents: components.reduce((sum, component) => sum + component.amountCents, 0),
    unit: components[0]!.unit,
  };
}

export function buildAudioPricingPresentation(input: AudioPricingInput): {
  vendorSubtotalCents: number;
  durationSec: number;
  base: PricingSnapshot['base'];
  addons: PricingSnapshot['addons'];
  meta: Record<string, unknown>;
} {
  const durationSec = normalizeAudioDuration(input.durationSec);
  const voiceMode = input.voiceMode ?? null;
  const vendorFacts = buildAudioVendorCostFacts({
    pack: input.pack,
    durationSec,
    voiceMode,
    voiceModel: input.voiceModel,
    voiceSampleSeconds: input.voiceSampleSeconds,
    soundModel: input.soundModel,
    script: input.script,
    musicModel: input.musicModel,
    musicEnabled: input.musicEnabled,
  });
  const baseComponent = vendorFacts.components[0]!;
  const addonComponents = vendorFacts.components.slice(1);
  const rate = durationSec > 0
    ? Number((vendorFacts.vendorSubtotalCents / 100 / durationSec).toFixed(4))
    : vendorFacts.vendorSubtotalCents / 100;
  return {
    vendorSubtotalCents: vendorFacts.vendorSubtotalCents,
    durationSec,
    base: {
      seconds: durationSec,
      rate,
      unit: baseComponent.unit,
      amountCents: baseComponent.amountCents,
    },
    addons: addonComponents.map((component) => ({
      type: component.type,
      amountCents: component.amountCents,
    })),
    meta: {
      surface: AUDIO_SURFACE,
      pack: input.pack,
      mood: input.mood ?? null,
      voiceMode,
      ...(input.voiceModel ? { voiceModel: input.voiceModel } : {}),
      ...(input.soundModel ? { soundModel: input.soundModel } : {}),
      pricingModel: 'audio_provider_cost_plus_margin',
      vendorCostCents: vendorFacts.vendorSubtotalCents,
      musicModel: input.musicModel ?? null,
      musicBpm: input.musicBpm ?? null,
      musicEnabled: input.musicEnabled ?? null,
      scriptBillingCharacters: getAudioPackConfig(input.pack).includesVoice
        ? countAudioBillingCharacters(input.script, durationSec)
        : undefined,
      vendorCostComponents: vendorFacts.components,
    },
  };
}

export function clampAudioDuration(durationSec: number): number {
  return Math.min(AUDIO_MAX_DURATION_SEC, normalizeAudioDuration(durationSec));
}

export function normalizeAudioDuration(durationSec: number): number {
  if (!Number.isFinite(durationSec)) return AUDIO_MIN_DURATION_SEC;
  return Math.max(AUDIO_MIN_DURATION_SEC, Math.round(durationSec));
}

export function formatAudioDurationLabel(durationSec: number): string {
  const seconds = normalizeAudioDuration(durationSec);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return remainder ? `${minutes}m${remainder.toString().padStart(2, '0')}s` : `${minutes}m`;
}
