import { AUDIO_CHARACTER_ROUTES, AUDIO_QWEN_CLONE, AUDIO_SEED_15, AUDIO_VOICE_MODEL_LABELS } from '@/lib/audio-generation';
import type { ValidatedAudioGenerateRequest } from '../audio-generate-validation';
import { runAudioRoleWithFallback } from './fal-runner';
import { normalizeObject } from './response';
import type { AudioProviderSubscribe } from './types';

/** The temporary embedding is only passed to the paired TTS step. Never put it in job metadata. */
export async function generateReferenceSpeech(input: ValidatedAudioGenerateRequest, sample: string | null, subscribe?: AudioProviderSubscribe) {
  const language = input.language ?? 'auto';
  const model = input.voiceModel;
  if (Boolean(input.voiceSampleUrl) !== Boolean(sample)) throw new Error('Missing or unexpected voice sample.');
  if (model === 'seed-1.5') {
    const direction = [
      sample ? 'Match the speaker in reference audio 1, including their timbre and cadence.' : 'One ' + input.voiceGender + ' speaker.',
      language === 'auto' ? 'Use the language of the script.' : 'Speak in ' + language + '.',
      input.voiceDelivery + ' delivery, ' + input.voiceProfile + ' tone. Clean dry speech only. No music or sound effects.',
      'Speak only the following lines verbatim:', input.script,
    ].join('\n');
    return runAudioRoleWithFallback('tts', () => ({
      prompt: direction, ...(sample ? { audio_urls: [sample] } : {}),
      output_format: input.seedAudioOutputFormat, sample_rate: input.seedAudioSampleRate,
      speed: input.seedAudioSpeed, volume: input.seedAudioVolume, pitch: input.seedAudioPitch,
    }), { candidates: [{ key: 'seed_audio_1_5', model: AUDIO_SEED_15, label: AUDIO_VOICE_MODEL_LABELS[model] }], subscribe });
  }
  if (model !== 'qwen3-1.7b') throw new Error('Unsupported reference speech model.');
  const embedding = sample ? await runAudioRoleWithFallback('voiceClone', () => ({ audio_url: sample }), {
    candidates: [{ key: 'qwen3_embedding', model: AUDIO_QWEN_CLONE, label: 'Qwen3 voice encoding' }], subscribe,
    readAudioUrl(data) {
      const url = normalizeObject(normalizeObject(data)?.speaker_embedding)?.url;
      return typeof url === 'string' && url.startsWith('https://') ? url : null;
    },
  }) : null;
  if (sample && !embedding?.url) throw new Error('Missing voice embedding.');
  const route = AUDIO_CHARACTER_ROUTES[model];
  return runAudioRoleWithFallback('tts', () => ({
    text: input.script, language: language[0].toUpperCase() + language.slice(1), max_new_tokens: 8192,
    ...(embedding ? { speaker_voice_embedding_file_url: embedding.url } : { voice: input.qwenVoice }),
  }), { candidates: [{ key: route.key, model: route.model, label: AUDIO_VOICE_MODEL_LABELS[model] }], subscribe });
}
