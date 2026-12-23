import { isSignedMediaUrl } from '@/lib/media';
import type { MediaReadAccess } from '@/lib/media-read-access';
import { AUDIO_ELEVEN_VOICE_IDS, DEFAULT_ELEVEN_VOICE_ID } from './audio-eleven-voices';
import {
  DEFAULT_MP3_SPEECH_KBPS, voiceMp3Rates, AUDIO_LANGUAGE_VALUES, AUDIO_QWEN_VOICES, AUDIO_VOICE_MODELS, acceptsVoiceSample, isElevenVoice, isMinimaxVoice,
  type AudioMusicModel, type AudioQualityMusicModel, type AudioSoundModel,
  AUDIO_AMBIENCE_DURATION_OPTIONS_SEC,
  AUDIO_LYRIA3_BPM_VALUES,
  AUDIO_LYRIA3_CLIP_DURATION_OPTIONS_SEC,
  AUDIO_MUSIC_MODEL_VALUES,
  AUDIO_LYRIA3_PRO_DURATION_OPTIONS_SEC,
  AUDIO_MINIMAX_VOICE_VALUES,
  AUDIO_INTENSITY_VALUES,
  AUDIO_MOOD_VALUES,
  voiceOutputForModel,
  AUDIO_SEED_AUDIO_VOICE_VALUES,
  AUDIO_SFX_DURATION_OPTIONS_SEC,
  AUDIO_SFX_MAX_PROMPT_LENGTH,
  AUDIO_VOICE_DELIVERY_VALUES,
  AUDIO_VOICE_GENDER_VALUES,
  AUDIO_VOICE_PROFILE_VALUES,
  type AudioGenerateRequestBody,
  type AudioPackId,
  type AudioVoiceModel,
  type AudioVoiceGender,
} from './audio-generation';
import type { ToolAssetRef } from './toolbox/contract';
import type { MediaFacts } from '@/lib/media-identity';

export const AUDIO_CREATION_INTENTS = ['voice', 'music', 'song', 'sfx', 'ambience'] as const;
export type AudioCreationIntent = typeof AUDIO_CREATION_INTENTS[number];
export const AUDIO_INTENT_PACK: Record<AudioCreationIntent, AudioPackId> = {
  voice: 'voice_only', music: 'music_only', song: 'song', sfx: 'sfx_only', ambience: 'ambience_only',
};
export type AudioCreationDraft = {
  prompt: string; script: string; lyrics: string; durationSec: number;
  voiceBitrateKbps: number;
  elevenVoiceId: string; elevenStability: number; elevenSimilarityBoost: number;
  qwenVoice: string; soundModel?: AudioSoundModel; voiceModel: AudioVoiceModel; voice: string; minimaxVoiceId: string; speed: number; volume: number; pitch: number;
  outputFormat: string; sampleRate: number; voiceDelivery: string; voiceProfile: string; voiceGender: string;
  language: string; musicModel: AudioMusicModel; qualityMusicModel: AudioQualityMusicModel; bpm: number; mood: string; intensity: string;
  /** UI intent survives reloads even if the private media grant cannot be restored. */
  referenceRequired?: boolean;
  /** An intentional clear is different from the first visit to a musical arrangement. */
  arrangementEdited?: boolean;
  catalogVoiceModel?: AudioVoiceModel;
  /** A directed voice has no named tier or MP3 rate. Restore both when the user chooses a portrait again. */
  lastPortrait?: { model: 'eleven-v4' | 'eleven-v4-turbo'; bitrateKbps: number };
  reference: (MediaReadAccess & { url: string; name: string; ref?: ToolAssetRef; mediaFacts?: MediaFacts }) | null;
};
function portraitSettings(draft: AudioCreationDraft): AudioCreationDraft['lastPortrait'] {
  const { voiceModel, voiceBitrateKbps, lastPortrait } = draft;
  const previous = voiceModel === 'eleven-v4' || voiceModel === 'eleven-v4-turbo'
    ? { model: voiceModel, bitrateKbps: voiceBitrateKbps } : lastPortrait;
  if (!previous || !isElevenVoice(previous.model)) return undefined;
  return { model: previous.model, bitrateKbps: voiceMp3Rates(previous.model).includes(previous.bitrateKbps)
    ? previous.bitrateKbps : DEFAULT_MP3_SPEECH_KBPS };
}

export function directedVoiceSelection(draft: AudioCreationDraft, voiceGender: AudioVoiceGender): Partial<AudioCreationDraft> {
  return { voiceModel: 'seed-1.5', voiceGender, lastPortrait: portraitSettings(draft) };
}

export function portraitVoiceSelection(draft: AudioCreationDraft, elevenVoiceId: string): Partial<AudioCreationDraft> {
  const previous = portraitSettings(draft);
  return { voiceModel: previous?.model ?? 'eleven-v4', elevenVoiceId,
    voiceBitrateKbps: previous?.bitrateKbps ?? DEFAULT_MP3_SPEECH_KBPS };
}

export function newAudioDraft(intent: AudioCreationIntent, qualityMusicModel: AudioQualityMusicModel = 'lyria-3.5'): AudioCreationDraft {
  return { prompt: '', script: '', lyrics: '', durationSec: intent === 'sfx' ? 8 : intent === 'ambience' ? 60 : 30,
    arrangementEdited: false, voiceBitrateKbps: DEFAULT_MP3_SPEECH_KBPS,
    elevenVoiceId: DEFAULT_ELEVEN_VOICE_ID, elevenStability: 0.5, elevenSimilarityBoost: 0.75,
    soundModel: intent === 'song' ? 'minimax-music-3' : intent === 'ambience' || intent === 'sfx' ? 'stable-audio-3' : undefined,
    qwenVoice: AUDIO_QWEN_VOICES[0], voiceModel: 'eleven-v4', voice: 'default', minimaxVoiceId: 'English_FriendlyPerson', speed: 1.06, volume: 1, pitch: 0,
    outputFormat: 'mp3', sampleRate: 24000, voiceDelivery: 'cinematic', voiceProfile: 'balanced', voiceGender: 'female',
    language: 'auto', qualityMusicModel, musicModel: intent === 'music' ? qualityMusicModel : 'clip', bpm: 110, mood: 'dreamy', intensity: 'standard', referenceRequired: false, catalogVoiceModel: 'eleven-v4', reference: null };
}
function oneOf<T>(value: unknown, values: readonly T[], fallback: T): T {
  return values.includes(value as T) ? value as T : fallback;
}
/** Repairs stored drafts against the current controls before they can be quoted. */
export function repairAudioCreationDraft(intent: AudioCreationIntent, draft: AudioCreationDraft): AudioCreationDraft {
  const defaults = newAudioDraft(intent);
  const hasLongMusicDuration = AUDIO_LYRIA3_PRO_DURATION_OPTIONS_SEC.includes(draft.durationSec as typeof AUDIO_LYRIA3_PRO_DURATION_OPTIONS_SEC[number]) && draft.durationSec > 30;
  const musicModel = hasLongMusicDuration && draft.musicModel !== 'lyria-3.5' && draft.musicModel !== 'lyria-4'
    ? 'pro'
    : oneOf(draft.musicModel, AUDIO_MUSIC_MODEL_VALUES, defaults.musicModel);
  const durationSec = intent === 'music'
    ? musicModel === 'clip'
      ? AUDIO_LYRIA3_CLIP_DURATION_OPTIONS_SEC[0]
      : oneOf(draft.durationSec, AUDIO_LYRIA3_PRO_DURATION_OPTIONS_SEC, AUDIO_LYRIA3_PRO_DURATION_OPTIONS_SEC[0])
    : intent === 'song' && (draft.soundModel === 'minimax-music-3' || draft.soundModel === 'ace-step')
      ? oneOf(draft.durationSec, AUDIO_LYRIA3_PRO_DURATION_OPTIONS_SEC, 60)
    : intent === 'sfx'
      ? oneOf(draft.durationSec, AUDIO_SFX_DURATION_OPTIONS_SEC, defaults.durationSec)
      : intent === 'ambience'
        ? oneOf(draft.durationSec, AUDIO_AMBIENCE_DURATION_OPTIONS_SEC, defaults.durationSec)
        : defaults.durationSec;
  // A sample provider ignores the catalogue MP3 control. Keep its saved value
  // so removing a sample after a reload restores the selected voice exactly.
  const voiceModel = draft.reference && !acceptsVoiceSample(draft.voiceModel) ? 'seed'
    : draft.referenceRequired && !acceptsVoiceSample(draft.voiceModel) ? 'seed-1.5'
    : oneOf(draft.voiceModel, AUDIO_VOICE_MODELS, defaults.voiceModel);
  const bitrateModel = draft.reference || draft.referenceRequired ? draft.catalogVoiceModel : draft.voiceModel;
  return {
    ...draft,
    durationSec,
    referenceRequired: intent === 'voice' && (draft.referenceRequired === true || Boolean(draft.reference)),
    catalogVoiceModel: oneOf(draft.catalogVoiceModel, AUDIO_VOICE_MODELS, defaults.voiceModel),
    ...(draft.lastPortrait ? { lastPortrait: portraitSettings(draft) } : {}),
    voiceModel,
    qwenVoice: oneOf(draft.qwenVoice, AUDIO_QWEN_VOICES, defaults.qwenVoice),
    soundModel: intent === 'song' && (draft.soundModel === 'minimax-music-3' || draft.soundModel === 'ace-step') ? draft.soundModel
      : (intent === 'ambience' || intent === 'sfx') && (draft.soundModel === 'stable-audio-3' || draft.soundModel === 'stable-audio-3-small-sfx') ? draft.soundModel : undefined,
    voiceBitrateKbps: oneOf(draft.voiceBitrateKbps, voiceMp3Rates(bitrateModel), DEFAULT_MP3_SPEECH_KBPS),
    elevenVoiceId: oneOf(draft.elevenVoiceId, AUDIO_ELEVEN_VOICE_IDS, defaults.elevenVoiceId),
    elevenStability: typeof draft.elevenStability === 'number' && Number.isFinite(draft.elevenStability) && draft.elevenStability >= 0 && draft.elevenStability <= 1 ? draft.elevenStability : defaults.elevenStability,
    elevenSimilarityBoost: typeof draft.elevenSimilarityBoost === 'number' && Number.isFinite(draft.elevenSimilarityBoost) && draft.elevenSimilarityBoost >= 0 && draft.elevenSimilarityBoost <= 1 ? draft.elevenSimilarityBoost : defaults.elevenSimilarityBoost,
    minimaxVoiceId: oneOf(draft.minimaxVoiceId, AUDIO_MINIMAX_VOICE_VALUES, defaults.minimaxVoiceId),
    voice: oneOf(draft.voice, AUDIO_SEED_AUDIO_VOICE_VALUES, defaults.voice),
    speed: typeof draft.speed === 'number' && draft.speed >= 0.5 && draft.speed <= 2 ? draft.speed : defaults.speed,
    volume: typeof draft.volume === 'number' && draft.volume >= 0.5 && draft.volume <= 2 ? draft.volume : defaults.volume,
    pitch: typeof draft.pitch === 'number' && draft.pitch >= -12 && draft.pitch <= 12 ? draft.pitch : defaults.pitch,
    ...voiceOutputForModel(voiceModel,draft.outputFormat,draft.sampleRate),
    voiceDelivery: oneOf(draft.voiceDelivery, AUDIO_VOICE_DELIVERY_VALUES, defaults.voiceDelivery),
    voiceProfile: oneOf(draft.voiceProfile, AUDIO_VOICE_PROFILE_VALUES, defaults.voiceProfile),
    voiceGender: oneOf(draft.voiceGender, AUDIO_VOICE_GENDER_VALUES, defaults.voiceGender),
    language: oneOf(draft.language, AUDIO_LANGUAGE_VALUES, defaults.language),
    musicModel,
    qualityMusicModel: musicModel === 'lyria-4' || musicModel === 'lyria-3.5' ? musicModel
      : draft.qualityMusicModel === 'lyria-4' ? 'lyria-4' : 'lyria-3.5',
    bpm: oneOf(draft.bpm, AUDIO_LYRIA3_BPM_VALUES, defaults.bpm),
    mood: oneOf(draft.mood, AUDIO_MOOD_VALUES, defaults.mood),
    intensity: oneOf(draft.intensity, AUDIO_INTENSITY_VALUES, defaults.intensity),
  };
}
export function isAudioIntent(value: unknown): value is AudioCreationIntent {
  return typeof value === 'string' && (AUDIO_CREATION_INTENTS as readonly string[]).includes(value);
}
export function buildAudioCreationRequest(intent: AudioCreationIntent, draft: AudioCreationDraft, locale: string): AudioGenerateRequestBody {
  const base = { pack: AUDIO_INTENT_PACK[intent], locale };
  if (intent === 'voice') {
    // Older drafts stored the previous preset alongside an overriding Seed reference.
    const voiceModel = draft.reference && !acceptsVoiceSample(draft.voiceModel) ? 'seed' : draft.voiceModel;
    const voice = { ...base, voiceModel, script: draft.script.trim(), language: draft.language,
      ...(draft.voiceBitrateKbps && draft.voiceBitrateKbps !== DEFAULT_MP3_SPEECH_KBPS && voiceMp3Rates(voiceModel).includes(draft.voiceBitrateKbps)
        ? { voiceBitrateKbps: draft.voiceBitrateKbps } : {}) };
    if (isElevenVoice(voiceModel)) return { ...voice, elevenVoiceId: draft.elevenVoiceId,
      elevenStability: draft.elevenStability, elevenSimilarityBoost: draft.elevenSimilarityBoost };
    if (voiceModel === 'qwen3-1.7b') return { ...voice,
      ...(draft.reference ? { voiceSampleUrl: draft.reference.url } : draft.referenceRequired ? {} : { qwenVoice: draft.qwenVoice }) };
    const controls = { seedAudioSpeed: draft.speed, seedAudioVolume: draft.volume, seedAudioPitch: draft.pitch };
    if (isMinimaxVoice(voiceModel)) return { ...voice, ...controls, minimaxVoiceId: draft.minimaxVoiceId };
    return { ...voice, ...controls, ...(voiceModel === 'seed' && !draft.reference && !draft.referenceRequired ? { seedAudioVoice: draft.voice } : {}),
      voiceSampleUrl: draft.reference?.url, seedAudioOutputFormat: draft.outputFormat, seedAudioSampleRate: draft.sampleRate,
      voiceDelivery: draft.voiceDelivery, voiceProfile: draft.voiceProfile,
      ...(!draft.reference && !draft.referenceRequired ? { voiceGender: draft.voiceGender } : {}) };
  }
  if (intent === 'song') return { ...base, prompt: draft.prompt.trim(), lyrics: draft.lyrics.trim(),
    ...(draft.soundModel === 'minimax-music-3' || draft.soundModel === 'ace-step' ? { soundModel: draft.soundModel, durationSec: draft.durationSec } : {}) };
  if (intent === 'ambience') return { ...base, prompt: draft.prompt.trim(), durationSec: draft.durationSec, soundModel: draft.soundModel };
  if (intent === 'music') return { ...base, prompt: draft.prompt.trim(), durationSec: draft.durationSec, musicModel: draft.musicModel, musicBpm: draft.bpm, mood: draft.mood,
    ...(draft.intensity && draft.intensity !== 'standard' ? { intensity: draft.intensity } : {}) };
  return { ...base, prompt: draft.prompt.trim(), durationSec: draft.durationSec, ...(draft.soundModel ? {soundModel: draft.soundModel} : {}) };
}
export function isAudioDraftReady(intent: AudioCreationIntent, draft: AudioCreationDraft) {
  if (intent === 'voice') return (!draft.referenceRequired || Boolean(draft.reference)) && draft.script.trim().length > 0 && draft.script.length <= 5000;
  if (intent === 'song') return draft.prompt.trim().length >= 10 && draft.prompt.length <= 2000 && draft.lyrics.trim().length > 0 && draft.lyrics.length <= 3500;
  const maxPromptLength = intent === 'sfx' ? AUDIO_SFX_MAX_PROMPT_LENGTH : 2000;
  return draft.prompt.trim().length > 0 && draft.prompt.length <= maxPromptLength && draft.durationSec >= 3 && draft.durationSec <= (intent === 'sfx' ? 30 : 184);
}

/** Persist canonical audio identity, never temporary transport grants. */
export function serializeAudioReference(reference: AudioCreationDraft['reference']): AudioCreationDraft['reference'] {
  if (!reference || isSignedMediaUrl(reference.url) || reference.url.startsWith('blob:')) return null;
  return { url: reference.url, name: reference.name, ref: reference.ref, mediaFacts: reference.mediaFacts,
    readAccessOwnerId: reference.readAccessOwnerId, readAccessRef: reference.readAccessRef,
    readAccessRevision: reference.readAccessRevision };
}
