'use client';
import { AUDIO_ELEVEN_VOICES } from '@/lib/audio-eleven-voices';
import { AUDIO_MINIMAX_VOICE_VALUES, AUDIO_QWEN_VOICES, AUDIO_SEED_AUDIO_VOICE_VALUES, AUDIO_VOICE_MODELS,
  AUDIO_VOICE_MODEL_LABELS, acceptsVoiceSample, isElevenVoice, isMinimaxVoice, type AudioVoiceModel } from '@/lib/audio-generation';
import type { AudioCreationDraft } from '@/lib/audio-creation';
import type { AudioCreationCopy } from '../_lib/audio-creation-copy';

export type VoiceSelection = Pick<AudioCreationDraft, 'voiceModel' | 'voice' | 'minimaxVoiceId' | 'elevenVoiceId' | 'qwenVoice'>;

export function AudioVoicePicker({ value, hasSample, copy, onChange, separateSeedPicker }: {
  separateSeedPicker?: boolean; value: VoiceSelection; hasSample: boolean; copy: AudioCreationCopy; onChange(patch: Partial<VoiceSelection>): void;
}) {
  const model = value.voiceModel;
  const eleven = isElevenVoice(model);
  const minimax = isMinimaxVoice(model);
  const qwen = model === 'qwen3-1.7b';
  const field = eleven ? 'elevenVoiceId' : minimax ? 'minimaxVoiceId' : qwen ? 'qwenVoice' : 'voice';
  return <>
    <label>{copy.model}<select aria-label={copy.model} value={model}
      onChange={event => onChange({ voiceModel: event.target.value as AudioVoiceModel })}>
      {AUDIO_VOICE_MODELS.map(id => <option key={id} disabled={hasSample && !acceptsVoiceSample(id)} value={id}>{AUDIO_VOICE_MODEL_LABELS[id]}</option>)}
    </select></label>
    {!(separateSeedPicker && model === 'seed' && !hasSample) && <label>{copy.voice}<select aria-label={copy.voice} disabled={hasSample || model === 'seed-1.5'}
      value={hasSample ? 'reference' : model === 'seed-1.5' ? 'direction' : value[field]}
      onChange={event => onChange({ [field]: event.target.value })}>
      {hasSample ? <option value="reference">{copy.reference}</option>
        : model === 'seed-1.5' ? <option value="direction">{copy.direction}</option>
        : eleven ? AUDIO_ELEVEN_VOICES.map(v => <option key={v.id} value={v.id}>{v.name} · {copy.genderLabels[v.gender]} · {copy.accentLabels[v.accent]} (EN)</option>)
        : minimax ? AUDIO_MINIMAX_VOICE_VALUES.map(v => <option key={v} value={v}>{v === 'English_FriendlyPerson' ? 'Friendly Person · EN' : 'Wise Woman'}</option>)
        : qwen ? AUDIO_QWEN_VOICES.map(v => <option key={v} value={v}>{v.replaceAll('_', ' ')}</option>)
        : AUDIO_SEED_AUDIO_VOICE_VALUES.map(v => <option key={v} value={v}>{v === 'default' ? copy.auto : v.split('_')[0].replace(/^./, letter => letter.toUpperCase())}</option>)}
    </select></label>}
  </>;
}
