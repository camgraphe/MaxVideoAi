import { AUDIO_CHARACTER_ROUTES, AUDIO_SOUND_ROUTES, AUDIO_VOICE_MODEL_LABELS, type AudioSoundModel, AUDIO_AMBIENCE_MODEL_ID, AUDIO_MINIMAX_SPEECH_MODEL_ID, AUDIO_SONG_MODEL_ID } from '@/lib/audio-generation';
import type { ValidatedAudioGenerateRequest } from '../audio-generate-validation';
import { runAudioRoleWithFallback } from './fal-runner';
import type { AudioProviderSubscribe } from './types';
import { AUDIO_ELEVEN_V4_MODEL_ID } from '@/lib/audio-eleven-voices';

export async function generateElevenVoiceTrack(input: ValidatedAudioGenerateRequest, subscribe?: AudioProviderSubscribe) {
  const languageCodes: Record<string, string> = { english: 'en', french: 'fr', spanish: 'es', german: 'de' };
  const candidate = input.voiceModel === 'eleven-v4-turbo'
    ? { ...AUDIO_CHARACTER_ROUTES[input.voiceModel], label: AUDIO_VOICE_MODEL_LABELS[input.voiceModel] }
    : { key: 'eleven_v4', label: 'Eleven v4', model: AUDIO_ELEVEN_V4_MODEL_ID };
  return runAudioRoleWithFallback('tts', () => ({
    text: input.script, voice: input.elevenVoiceId, stability: input.elevenStability,
    similarity_boost: input.elevenSimilarityBoost,
    ...(input.language && input.language !== 'auto' ? { language_code: languageCodes[input.language] } : {}),
    output_format: `mp3_44100_${input.voiceBitrateKbps ?? 128}`, apply_text_normalization: 'auto', timestamps: true,
  }), { candidates: [candidate], subscribe });
}

/** Exact routes: one candidate means no second paid generation after failure/timeout. */
export async function generateSongTrack(input: { prompt: string; lyrics: string; soundModel?: AudioSoundModel; durationSec?: number }, subscribe?: AudioProviderSubscribe) {
  if (input.soundModel === 'ace-step') return runAudioRoleWithFallback('music', () => ({
    tags: input.prompt, lyrics: input.lyrics, duration: input.durationSec,
  }), { candidates: [AUDIO_SOUND_ROUTES[input.soundModel]], subscribe });
  if (input.soundModel === 'minimax-music-3') return runAudioRoleWithFallback('music', () => ({
    prompt: input.prompt, lyrics: input.lyrics, duration: input.durationSec,
  }), { candidates: [AUDIO_SOUND_ROUTES[input.soundModel]], subscribe });
  return runAudioRoleWithFallback('music', () => ({
    prompt: input.prompt, lyrics: input.lyrics, lyrics_optimizer: false, is_instrumental: false,
    audio_setting: { format: 'mp3', sample_rate: 44100, bitrate: 256000 },
  }), { candidates: [{ key: 'minimax_music_2_6', label: 'MiniMax Music 2.6', model: AUDIO_SONG_MODEL_ID }], subscribe });
}

export async function generateAmbienceTrack(input: { prompt: string; durationSec: number; soundModel?: AudioSoundModel }, subscribe?: AudioProviderSubscribe) {
  if (input.soundModel === 'stable-audio-3' || input.soundModel === 'stable-audio-3-small-sfx') return runAudioRoleWithFallback('soundDesign', () => ({
    prompt: input.prompt, duration: input.durationSec, negative_prompt: 'music, speech, singing', output_format: 'wav',
  }), { candidates: [AUDIO_SOUND_ROUTES[input.soundModel]], subscribe });
  return runAudioRoleWithFallback('soundDesign', () => ({
    prompt: `${input.prompt}\nContinuous environmental ambience. No music, speech or singing.`,
    seconds_total: input.durationSec, num_inference_steps: 8, guidance_scale: 1,
  }), { candidates: [{ key: 'stable_audio_25_ambience', label: 'Stable Audio 2.5', model: AUDIO_AMBIENCE_MODEL_ID }], subscribe });
}

export async function generateMinimaxVoiceTrack(input: ValidatedAudioGenerateRequest, subscribe?: AudioProviderSubscribe) {
  const modern = input.voiceModel === 'minimax-2.8-hd' || input.voiceModel === 'minimax-2.8-turbo'
    ? { ...AUDIO_CHARACTER_ROUTES[input.voiceModel], label: AUDIO_VOICE_MODEL_LABELS[input.voiceModel] } : null;
  const language = input.language && input.language !== 'auto'
    ? input.language[0].toUpperCase() + input.language.slice(1) : 'auto';
  return runAudioRoleWithFallback('tts', () => ({
    ...(modern ? { prompt: input.script } : { text: input.script }),
    voice_setting: { voice_id: input.minimaxVoiceId, speed: input.seedAudioSpeed ?? 1, vol: input.seedAudioVolume ?? 1,
      pitch: input.seedAudioPitch ?? 0, emotion: 'neutral', english_normalization: language === 'English' },
    audio_setting: { format: 'mp3', sample_rate: 44100, channel: 1, ...(input.voiceBitrateKbps ? { bitrate: input.voiceBitrateKbps * 1000 } : {}) },
    language_boost: language, output_format: 'url',
  }), { candidates: [modern ?? { key: 'minimax_speech_02_hd', label: 'MiniMax Speech-02 HD', model: AUDIO_MINIMAX_SPEECH_MODEL_ID }], subscribe });
}
