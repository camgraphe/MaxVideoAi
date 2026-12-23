'use client';
import { AUDIO_LANGUAGE_VALUES, isElevenVoice, type AudioLanguage } from '@/lib/audio-generation';
import type { AudioCreationDraft } from '@/lib/audio-creation';
import { audioCreationCopy } from '../_lib/audio-creation-copy';
import { AudioVoicePicker } from './AudioVoicePicker.client';

export function AudioSoundtrackPicker({ locale, voice, selection, hasSample, onChange, language, setLanguage }: {
  locale: string; voice: boolean; selection: AudioCreationDraft;
  hasSample: boolean; onChange(patch: Partial<AudioCreationDraft>): void;
  language: AudioLanguage; setLanguage(value: AudioLanguage): void;
}) {
  const copy = audioCreationCopy(locale);
  if (!voice) return null;
  return <div className="grid gap-3 text-sm text-text-secondary sm:grid-cols-2 lg:col-span-2 [&_label]:grid [&_label]:min-w-0 [&_label]:gap-1 [&_select]:w-full [&_select]:rounded-lg [&_select]:border [&_select]:border-hairline [&_select]:bg-bg [&_select]:p-2 [&_select]:text-text-primary [&_input]:rounded-lg [&_input]:border [&_input]:border-hairline [&_input]:bg-bg [&_input]:p-2" >
    {voice && <>
      <AudioVoicePicker separateSeedPicker value={selection} copy={copy} hasSample={hasSample} onChange={onChange} />
      <label>{copy.language}<select value={language} onChange={e => setLanguage(e.target.value as AudioLanguage)}>
        {AUDIO_LANGUAGE_VALUES.map(v => <option value={v} key={v}>{v === 'auto' ? copy.auto : v}</option>)}
      </select></label>
      {isElevenVoice(selection.voiceModel) && <>
        <label>{copy.stability}<input type="number" min="0" max="1" step="0.01" value={selection.elevenStability} onChange={e => onChange({elevenStability:Number(e.target.value)})} /></label>
        <label>{copy.similarity}<input type="number" min="0" max="1" step="0.01" value={selection.elevenSimilarityBoost} onChange={e => onChange({elevenSimilarityBoost:Number(e.target.value)})} /></label>
      </>}
      {selection.voiceModel === 'qwen3-1.7b' && <p className="text-xs sm:col-span-2">{copy.sampleHint} {copy.encoding}</p>}
      {selection.voiceModel === 'seed-1.5' && <p className="text-xs sm:col-span-2">{copy.sampleHint}</p>}
    </>}
  </div>;
}
