import type { AppLocale } from '@/i18n/locales';
import { AUDIO_INTENT_PACK, newAudioDraft, type AudioCreationIntent } from '@/lib/audio-creation';
import {
  AUDIO_CINEMATIC_MAX_DURATION_SEC, AUDIO_MIN_DURATION_SEC, estimateVoiceScriptDurationSec,
  type AudioPricingInput, type AudioQualityMusicModel,
} from '@/lib/audio-generation';
import { audioQualityOptions, type AudioPriceRelation } from '@/lib/audio-quality-options';

// A shared, measurable example for time- and character-billed speakers. Never sent to a provider.
export const EXAMPLE_SCRIPT = 'At first light the signal flared above the river. Mara rolled under the gate, pulled her bicycle upright and raced along the towpath. Behind her, a train rattled across the stone bridge. For one perfect second she saw her brother at the window, one palm flat against the glass. She raised her hand. The train slid behind a bank of trees, and then she was alone on the road. She still had miles to go.';
const sampleSeconds = 10;

type AudioExample = {
  id: string;
  anchorId: string;
  mode: string;
  basis: string;
  intent: AudioCreationIntent | 'video';
  href: string;
  quotes: { quality: AudioPricingInput; eco: AudioPricingInput } | null;
};
export type CurrentAudioPriceRow = Omit<AudioExample, 'quotes'> & { quality: string; eco: string; priceRelation?: AudioPriceRelation };

const copy = {
  en: {
    voice: 'Voice-over', reference: 'My voice', music: 'Instrumental', song: 'Music with vocals',
    sfx: 'Sound effect', ambience: 'Ambience', video: 'Video soundtrack', videoVoice: 'Video with voice-over',
    characters: 'characters', sample: 'sample', max: 'max', source: 'source video',
  },
  fr: {
    voice: 'Voix off', reference: 'Ma voix', music: 'Instrumental', song: 'Musique avec chant',
    sfx: 'Bruitage', ambience: 'Ambiance', video: 'Sonoriser une vidéo', videoVoice: 'Vidéo avec voix off',
    characters: 'caractères', sample: 'extrait', max: 'max.', source: 'vidéo source',
  },
  es: {
    voice: 'Voz en off', reference: 'Mi voz', music: 'Instrumental', song: 'Música con voz',
    sfx: 'Efecto de sonido', ambience: 'Ambiente', video: 'Sonido para vídeo', videoVoice: 'Vídeo con voz en off',
    characters: 'caracteres', sample: 'muestra', max: 'máx.', source: 'vídeo de origen',
  },
};

/** Reuse the two choices offered in Audio. Keep existing inbound anchors and never price an invented video. */
export function currentAudioExamples(locale: AppLocale, music: AudioQualityMusicModel): AudioExample[] {
  const text = copy[locale];
  const example = (intent: AudioCreationIntent, id: string, anchorId: string, reference = false): AudioExample => {
    const draft = newAudioDraft(intent, music);
    if (reference) {
      draft.voiceModel = 'seed-1.5';
      draft.referenceRequired = true;
    }
    const plan = audioQualityOptions(intent, draft);
    const durationSec = intent === 'voice' ? estimateVoiceScriptDurationSec(EXAMPLE_SCRIPT) : draft.durationSec;
    const common: AudioPricingInput = {
      pack: AUDIO_INTENT_PACK[intent], durationSec,
      ...(intent === 'voice' && { script: EXAMPLE_SCRIPT, voiceMode: reference ? 'clone' as const : 'standard' as const }),
      ...(reference && { voiceSampleSeconds: sampleSeconds }),
      ...(intent === 'music' && { musicEnabled: true, musicBpm: draft.bpm }),
    };
    const seconds = `${durationSec}\u00a0s`;
    const script = `${Array.from(EXAMPLE_SCRIPT).length}\u00a0${text.characters}`;
    const basis = reference ? `${script} + ${text.sample}\u00a0${sampleSeconds}\u00a0s`
      : intent === 'voice' ? `${script} · ≈\u00a0${seconds}`
      : intent === 'song' ? `${seconds} ${text.max}` : seconds;
    return {
      id, anchorId, mode: reference ? text.reference : text[intent], basis, intent,
      href: `/app/audio?intent=${intent}${reference ? '#audio-voice-reference' : ''}`,
      quotes: plan?.eco ? { quality: { ...common, ...plan.quality }, eco: { ...common, ...plan.eco } } : null,
    };
  };
  const video = (id: string, mode: string): AudioExample => ({
    id, anchorId: `${id}-pricing`, mode, intent: 'video', quotes: null,
    href: `/app/audio?intent=video${id === 'audio-cinematic-voice' ? '#audio-video-voice' : ''}`,
    basis: `${AUDIO_MIN_DURATION_SEC}–${AUDIO_CINEMATIC_MAX_DURATION_SEC}\u00a0s · ${text.source}`,
  });
  return [
    example('voice', 'audio-voice-only', 'audio-voice-over-pricing'),
    example('voice', 'audio-voice-clone', 'seed-audio-reference-voice-pricing', true),
    example('music', 'audio-music-only', 'audio-music-only-pricing'),
    example('song', 'audio-song', 'audio-song-pricing'),
    example('sfx', 'audio-sfx-only', 'audio-sfx-pricing'),
    example('ambience', 'audio-ambience-only', 'audio-ambience-pricing'),
    video('audio-cinematic', text.video),
    video('audio-cinematic-voice', text.videoVoice),
  ];
}
