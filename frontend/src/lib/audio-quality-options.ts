import type { AudioCreationDraft, AudioCreationIntent } from './audio-creation';
import { AUDIO_SMALL_SFX_MAX_DURATION_SEC, isElevenVoice } from './audio-generation';

export type AudioQuality = 'quality' | 'eco';
export type AudioPriceRelation = 'lower' | 'higher' | 'same' | 'different-currency';
type Amount = { totalCents: number; currency: string };

/** Compare the alternative with the selected quote, after policy and rounding. */
export function audioPriceRelation(selected?: Amount | null, other?: Amount | null): AudioPriceRelation | undefined {
  if (!selected || !other) return undefined;
  if (selected.currency !== other.currency) return 'different-currency';
  if (selected.totalCents === other.totalCents) return 'same';
  return other.totalCents < selected.totalCents ? 'lower' : 'higher';
}

type Patch = Partial<Pick<AudioCreationDraft,'voiceModel' | 'soundModel' | 'musicModel'>>;
export type AudioQualityOptions = { choice: AudioQuality; quality: Patch; eco: Patch | null };

/** A choice is a named recipe, never a multiplier on the bill or a second inference.
 * Keep historical and unpaired presets intact, even when changing a recipe would cost less. */
export function audioQualityOptions(intent: AudioCreationIntent, draft: AudioCreationDraft): AudioQualityOptions | null {
  const pair = (first:boolean, quality:Patch, eco:Patch|null):AudioQualityOptions => ({ choice:first?'quality':'eco', quality, eco });
  if (intent === 'voice') {
    const model = draft.voiceModel;
    if (draft.reference || draft.referenceRequired) {
      return model === 'seed-1.5' || model === 'qwen3-1.7b'
        ? pair(model==='seed-1.5',{voiceModel:'seed-1.5'},{voiceModel:'qwen3-1.7b'}) : null;
    }
    if (isElevenVoice(model)) return pair(model==='eleven-v4',{voiceModel:'eleven-v4'},{voiceModel:'eleven-v4-turbo'});
    if (model === 'minimax-2.8-hd' || model === 'minimax-2.8-turbo')
      return pair(model==='minimax-2.8-hd',{voiceModel:'minimax-2.8-hd'},{voiceModel:'minimax-2.8-turbo'});
    return null;
  }
  if (intent === 'music') {
    // A prior explicit Pro selection at 30 s is not interchangeable with Clip.
    if (draft.musicModel === 'pro' && draft.durationSec === 30) return null;
    const quality = draft.musicModel === 'lyria-3.5' || draft.musicModel === 'lyria-4' ? draft.musicModel : draft.qualityMusicModel;
    return pair(draft.musicModel === quality, {musicModel:quality},{musicModel:draft.durationSec<=30?'clip':'pro'});
  }
  if (intent === 'song') return !draft.soundModel ? null
    : pair(draft.soundModel==='minimax-music-3',{soundModel:'minimax-music-3'},{soundModel:'ace-step'});
  const quality = draft.soundModel === 'stable-audio-3';
  const economy = intent === 'sfx' && draft.durationSec <= 10 ? undefined : 'stable-audio-3-small-sfx';
  if (!quality && draft.soundModel !== economy) return null;
  return pair(quality,{soundModel:'stable-audio-3'},draft.durationSec > AUDIO_SMALL_SFX_MAX_DURATION_SEC ? null : {soundModel:economy});
}

/** Preserve the selected tier while editing length. Never shorten an existing take. */
export function applyAudioDuration(intent: AudioCreationIntent, draft: AudioCreationDraft, durationSec:number): Partial<AudioCreationDraft> {
  const plan = audioQualityOptions(intent,draft);
  if (intent === 'music') return { durationSec, musicModel:plan?.choice==='eco' ? durationSec<=30?'clip':'pro' : draft.musicModel };
  if (plan?.choice==='eco' && intent==='sfx') return { durationSec, soundModel:durationSec<=10?undefined:'stable-audio-3-small-sfx' };
  return {durationSec};
}
