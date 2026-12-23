import { AUDIO_SOUND_ROUTES, AUDIO_VIDEO_SFX_SAMPLES, type AudioIntensity, type AudioMood } from '@/lib/audio-generation';
import { runAudioRoleWithFallback } from './fal-runner';
import { buildSoundDesignPrompt, limitProviderPrompt } from './prompts';
import { normalizeObject } from './response';
import { AUDIO_SOUND_DESIGN_PROVIDERS as providers } from './roster';
import type { AudioProviderResult, AudioProviderSubscribe } from './types';

function readAudioFileUrl(file: unknown): string | null {
  const url = normalizeObject(file)?.url;
  return typeof url === 'string' && /^https?:\/\//i.test(url) ? url : null;
}

function readMireloEffects(data: unknown): string | null {
  const audio = normalizeObject(data)?.audio;
  return Array.isArray(audio) && audio.length === AUDIO_VIDEO_SFX_SAMPLES ? readAudioFileUrl(audio[0]) : null;
}

function readElevenLabsEffects(data: unknown): string | null {
  return readAudioFileUrl(normalizeObject(data)?.audio);
}

export async function generateSoundDesignTrack(input: {
  sourceVideoUrl?: string | null;
  durationSec: number;
  mood: AudioMood;
  intensity: AudioIntensity;
  prompt?: string | null;
  model?: string;
}, options?: { subscribe?: AudioProviderSubscribe }): Promise<AudioProviderResult> {
  const compatible = input.sourceVideoUrl ? [providers.video, providers.legacyVideo, AUDIO_SOUND_ROUTES['mirelo-2.1']] : [providers.text, providers.legacyText, AUDIO_SOUND_ROUTES['stable-audio-3'], AUDIO_SOUND_ROUTES['stable-audio-3-small-sfx']];
  const candidate = input.model ? compatible.find(provider => provider.model === input.model) : compatible[0];
  if (!candidate) throw new Error('The quoted sound effects model does not support this source.');

  const providerOptions = { candidates: [candidate], subscribe: options?.subscribe };
  if (candidate === AUDIO_SOUND_ROUTES['stable-audio-3'] || candidate === AUDIO_SOUND_ROUTES['stable-audio-3-small-sfx']) {
    return runAudioRoleWithFallback('soundDesign', () => ({
      prompt: input.prompt, duration: input.durationSec, negative_prompt: 'music, speech, singing', output_format: 'wav',
    }), providerOptions);
  }
  if (candidate === providers.text) {
    return runAudioRoleWithFallback('soundDesign', () => ({
      text: input.prompt,
      duration_seconds: input.durationSec,
      prompt_influence: 0.7,
      loop: false,
      output_format: 'mp3_44100_128',
    }), { ...providerOptions, readAudioUrl: readElevenLabsEffects });
  }

  if (candidate === providers.video || candidate === AUDIO_SOUND_ROUTES['mirelo-2.1']) {
    const prompt = input.prompt?.trim() || limitProviderPrompt(buildSoundDesignPrompt(input.mood, input.intensity));
    return runAudioRoleWithFallback('soundDesign', () => ({
      video_url: input.sourceVideoUrl!,
      text_prompt: prompt,
      negative_prompt: 'music, dialogue, singing',
      duration: input.durationSec,
      num_samples: AUDIO_VIDEO_SFX_SAMPLES,
      preserve_speech: false,
      return_speech: false,
      upload_audio_format: 'wav',
    }), { ...providerOptions, readAudioUrl: readMireloEffects });
  }

  const prompt = limitProviderPrompt(buildSoundDesignPrompt(input.mood, input.intensity, input.prompt));
  if (candidate === providers.legacyVideo) {
    return runAudioRoleWithFallback('soundDesign', () => ({
      video_url: input.sourceVideoUrl!,
      text_prompt: prompt,
      duration: input.durationSec,
      num_samples: 2,
    }), providerOptions);
  }

  return runAudioRoleWithFallback('soundDesign', () => ({
    prompt,
    negative_prompt: 'vocals, speech, dialogue, singing, music bed, clipping, distortion',
    duration: input.durationSec,
    num_steps: input.intensity === 'intense' ? 30 : 25,
    cfg_strength: input.intensity === 'subtle' ? 3.6 : input.intensity === 'intense' ? 5.2 : 4.5,
  }), providerOptions);
}
