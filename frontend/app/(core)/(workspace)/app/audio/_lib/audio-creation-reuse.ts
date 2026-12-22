import { acceptsVoiceSample, AUDIO_MINIMAX_VOICE_VALUES, AUDIO_QWEN_VOICES, AUDIO_SEED_AUDIO_VOICE_VALUES, isElevenVoice, isMinimaxVoice, isAudioVoiceModel, coerceAudioLyria3Model, AUDIO_SOUND_MODELS } from '@/lib/audio-generation';
import { DEFAULT_ELEVEN_VOICE_ID, findElevenVoice } from '@/lib/audio-eleven-voices';
import type { AudioCreationDraft } from '@/lib/audio-creation';
import type { AudioJobSettingsSnapshot } from './audio-workspace-types';

export function hasReusableSpeaker(snapshot?: AudioJobSettingsSnapshot | null): boolean {
  if (!snapshot || !isAudioVoiceModel(snapshot.voiceModel)) return false;
  const model = snapshot.voiceModel;
  if (snapshot.refs?.voiceSampleUrl) return acceptsVoiceSample(model);
  if (snapshot.voiceMode === 'clone') return false;
  if (isElevenVoice(model)) return Boolean(snapshot.elevenVoiceId && findElevenVoice(snapshot.elevenVoiceId));
  if (isMinimaxVoice(model)) return AUDIO_MINIMAX_VOICE_VALUES.some(id => id === snapshot.minimaxVoiceId);
  if (model === 'qwen3-1.7b') return AUDIO_QWEN_VOICES.some(id => id === snapshot.qwenVoice);
  return model === 'seed' && AUDIO_SEED_AUDIO_VOICE_VALUES.some(id => id !== 'default' && id === snapshot.seedAudioVoice);
}

/** Historical snapshots are the source of truth for recreation, including advanced voice settings. */
export function audioCreationReusePatch(snapshot: AudioJobSettingsSnapshot, draft: AudioCreationDraft, referenceLabel: string): Partial<AudioCreationDraft> {
  return {
    prompt: snapshot.prompt ?? '', script: snapshot.script ?? '', lyrics: snapshot.lyrics ?? '',
    voiceModel: isAudioVoiceModel(snapshot.voiceModel) ? snapshot.voiceModel : 'seed',
    qwenVoice: snapshot.qwenVoice ?? 'Ryan', soundModel: AUDIO_SOUND_MODELS.find(model => model === snapshot.soundModel),
    elevenVoiceId: snapshot.elevenVoiceId ?? DEFAULT_ELEVEN_VOICE_ID, elevenStability: snapshot.elevenStability ?? 0.5, elevenSimilarityBoost: snapshot.elevenSimilarityBoost ?? 0.75, minimaxVoiceId: snapshot.minimaxVoiceId ?? 'English_FriendlyPerson',
    voice: snapshot.seedAudioVoice ?? 'default', speed: snapshot.seedAudioSpeed ?? 1, volume: snapshot.seedAudioVolume ?? 1, pitch: snapshot.seedAudioPitch ?? 0,
    outputFormat: snapshot.seedAudioOutputFormat ?? 'mp3', sampleRate: snapshot.seedAudioSampleRate ?? 24000,
    voiceDelivery: snapshot.voiceDelivery ?? 'cinematic', voiceProfile: snapshot.voiceProfile ?? 'balanced', voiceGender: snapshot.voiceGender ?? 'female',
    language: snapshot.language ?? 'auto', mood: snapshot.mood ?? 'dreamy',
    durationSec: snapshot.requestedDurationSec ?? snapshot.durationSec ?? draft.durationSec, musicModel: coerceAudioLyria3Model(snapshot.musicModel) ?? 'clip', bpm: snapshot.musicBpm ?? 110,
    reference: snapshot.refs?.voiceSampleUrl ? { url: snapshot.refs.voiceSampleUrl, name: referenceLabel } : null,
  };
}
