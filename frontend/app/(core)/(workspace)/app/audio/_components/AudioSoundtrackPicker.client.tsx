'use client';
import { AUDIO_LANGUAGE_VALUES, isElevenVoice, type AudioLanguage, type AudioVoiceGender, type AudioVoiceDelivery, type AudioVoiceProfile } from '@/lib/audio-generation';
import type { AudioCreationDraft } from '@/lib/audio-creation';
import { audioCreationCopy } from '../_lib/audio-creation-copy';
import { AudioVoicePicker } from './AudioVoicePicker.client';

export type SoundtrackVoiceControls = {
  selection: AudioCreationDraft;
  onChange(patch: Partial<AudioCreationDraft>): void;
  language: AudioLanguage; setLanguage(value: AudioLanguage): void;
  voiceGender: AudioVoiceGender; setVoiceGender(value: AudioVoiceGender): void;
  voiceDelivery: AudioVoiceDelivery; setVoiceDelivery(value: AudioVoiceDelivery): void;
  voiceProfile: AudioVoiceProfile; setVoiceProfile(value: AudioVoiceProfile): void;
};

export function AudioSoundtrackPicker({ locale, hasSample, selection, onChange, language, setLanguage,
  voiceDelivery, setVoiceDelivery, voiceProfile, setVoiceProfile, busy,
}: SoundtrackVoiceControls & { locale: string; hasSample: boolean; busy: boolean }) {
  const copy = audioCreationCopy(locale);
  const seed = selection.voiceModel === 'seed' || selection.voiceModel === 'seed-1.5';
  return <fieldset disabled={busy} className="grid gap-3 text-sm text-text-secondary sm:grid-cols-2 lg:col-span-2 [&_label]:grid [&_label]:min-w-0 [&_label]:gap-1 [&_select]:w-full [&_select]:rounded-lg [&_select]:border [&_select]:border-hairline [&_select]:bg-bg [&_select]:p-2 [&_select]:text-text-primary [&_input]:rounded-lg [&_input]:border [&_input]:border-hairline [&_input]:bg-bg [&_input]:p-2" >
    <AudioVoicePicker separateSeedPicker value={selection} copy={copy} hasSample={hasSample} onChange={onChange} />
    <label>{copy.language}<select title={copy.pronunciationHint} value={language} onChange={e => setLanguage(e.target.value as AudioLanguage)}>
      {AUDIO_LANGUAGE_VALUES.map(v => <option value={v} key={v}>{copy.languageLabels[v]}</option>)}
    </select></label>
    {isElevenVoice(selection.voiceModel) && <>
      <label>{copy.stability}<input type="number" min="0" max="1" step="0.01" value={selection.elevenStability} onChange={e => onChange({elevenStability:Number(e.target.value)})} /></label>
      <label>{copy.similarity}<input type="number" min="0" max="1" step="0.01" value={selection.elevenSimilarityBoost} onChange={e => onChange({elevenSimilarityBoost:Number(e.target.value)})} /></label>
    </>}
    {seed && <>
      <label>{copy.delivery}<select value={voiceDelivery} onChange={event => setVoiceDelivery(event.target.value as AudioVoiceDelivery)}>
        {Object.entries(copy.deliveryLabels).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
      </select></label>
      <label>{copy.voiceProfile}<select value={voiceProfile} onChange={event => setVoiceProfile(event.target.value as AudioVoiceProfile)}>
        {Object.entries(copy.profileLabels).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
      </select></label>
    </>}
    {selection.voiceModel === 'qwen3-1.7b' && hasSample && <p className="text-xs sm:col-span-2">{copy.encoding}</p>}
  </fieldset>;
}
