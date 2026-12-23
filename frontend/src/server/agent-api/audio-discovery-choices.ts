import { newAudioDraft } from '@/lib/audio-creation';
import { audioQualityOptions } from '@/lib/audio-quality-options';
import type { listAudioCapabilities } from './audio-capabilities';

type Mode = ReturnType<typeof listAudioCapabilities>['modes'][number];
type Variant = Mode['variants'][number];
type Settings = Variant['settings'];
export type AudioSuggestion = { use: string; recommended?: Settings; economy?: Settings };

/** Guidance for fresh requests. Keep settings, revision and historical defaults unchanged.
 * The economy route is a candidate for comparison. Only a fresh quote establishes the price. */
export function audioDiscoveryChoices(mode: Mode, sampleOnly = false) {
  const available = mode.variants.filter(variant => variant.available);
  const suggestions: AudioSuggestion[] = [];
  const first: Variant[] = [];
  const find = (settings: Settings, sample: boolean) => available.find(entry => {
    if (sample && (mode.references.voiceSample !== 'by_variant' || entry.voiceSample !== 'optional')) return false;
    const value = entry.settings;
    return value.soundModel === settings.soundModel && value.voiceModel === settings.voiceModel
      && value.musicModel === settings.musicModel && value.musicEnabled === settings.musicEnabled;
  });
  const add = (use: string, preferred: Settings | null, economy: Settings | null, sample = false) => {
    if (sampleOnly && !sample) return;
    const best = preferred && find(preferred, sample);
    const cheaper = economy && find(economy, sample);
    if (!best && !cheaper) return;
    if (best) first.push(best);
    if (cheaper) first.push(cheaper);
    suggestions.push({ use, ...(best && {recommended:best.settings}), ...(cheaper && {economy:cheaper.settings}) });
  };
  if (mode.mode === 'cinematic' || mode.mode === 'cinematic_voice') {
    // The effects switch changes only the effects. Voice, source and music are independent.
    const voice = mode.mode === 'cinematic_voice';
    const base = { musicEnabled:false, ...(voice ? { voiceModel:'seed-1.5' as const } : {}) };
    add('synchronized_effects', { ...base, soundModel:'mirelo-2.1' }, base, voice && sampleOnly);
  } else if (mode.mode === 'voice_only') {
    const draft = newAudioDraft('voice');
    const preset = audioQualityOptions('voice',draft)!;
    const reference = audioQualityOptions('voice',{...draft,voiceModel:'seed-1.5',referenceRequired:true})!;
    add('voice_preset',preset.quality,preset.eco);
    add('voice_sample',reference.quality,reference.eco,true);
  } else if (mode.mode === 'music_only') {
    const quality = find({musicModel:'lyria-4'},false) ? 'lyria-4' : 'lyria-3.5';
    const draft = newAudioDraft('music',quality);
    for (const [use, durationSec] of [['instrumental_30s',30],['instrumental_other_lengths',60]] as const) {
      const pair = audioQualityOptions('music', {...draft,durationSec})!;
      add(use,pair.quality,pair.eco);
    }
  } else {
    const intent = mode.mode === 'sfx_only' ? 'sfx' : mode.mode === 'song' ? 'song' : 'ambience';
    const draft = newAudioDraft(intent);
    const pair = audioQualityOptions(intent,draft)!;
    if (intent === 'sfx') {
      add('effect_3_to_10s', pair.quality, pair.eco);
      const long = audioQualityOptions('sfx', {...draft,durationSec:15})!;
      add('effect_11_to_30s', long.quality, long.eco);
    } else add(intent === 'song' ? 'sung_lyrics' : 'background_ambience', pair.quality,pair.eco);
  }
  return { suggestions, variants: Array.from(new Set([...first, ...mode.variants])) };
}
