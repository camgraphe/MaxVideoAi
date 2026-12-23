'use client';

import { useState } from 'react';
import { ArrowLeft, ChevronDown, Upload, Pause, Play, Plus, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { findElevenVoice } from '@/lib/audio-eleven-voices';
import { isElevenVoice, isMinimaxVoice, type AudioVoiceGender } from '@/lib/audio-generation';
import { directedVoiceSelection, portraitVoiceSelection, type AudioCreationDraft } from '@/lib/audio-creation';
import { audioCreationCopy } from '../_lib/audio-creation-copy';
import { audioConsoleCopy } from '../_lib/audio-console-copy';
import { presetVoiceName } from '@/lib/audio-voice-labels';
import { AudioVoiceCatalog } from './AudioVoiceCatalog.client';
import { useVoiceAudition } from './AudioVoicePreview.client';
import { AudioVoiceTypes } from './AudioVoiceTypes.client';
import { AudioVoicePortrait } from './AudioVoicePortrait';
import { AudioSourcePreview } from './AudioSourcePreview.client';
import { AudioTakePlayer } from './AudioTakePlayer.client';
import video from './audio-soundtrack.module.css';

type Props = {
  locale: string;
  selection: AudioCreationDraft;
  onChange(patch: Partial<AudioCreationDraft>): void;
  voiceGender: AudioVoiceGender;
  setVoiceGender(value: AudioVoiceGender): void;
  sample: AudioCreationDraft['reference'];
  onRemove(): void;
  onImport(): void;
  busy: boolean;
};

export function AudioSoundtrackSpeaker({ locale, selection, onChange, voiceGender, setVoiceGender, sample, onRemove, onImport, busy }: Props) {
  const copy = audioCreationCopy(locale);
  const text = audioConsoleCopy(locale);
  const { voiceModel } = selection;
  const character = !sample && isElevenVoice(voiceModel) ? findElevenVoice(selection.elevenVoiceId) : null;
  const audition = useVoiceAudition(character?.id);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const Toggle = audition.playing ? Pause : Play;
  const label = character?.name ?? (isMinimaxVoice(voiceModel) ? presetVoiceName(selection.minimaxVoiceId)
    : voiceModel === 'qwen3-1.7b' ? presetVoiceName(selection.qwenVoice)
    : voiceModel === 'seed' && selection.voice !== 'default' ? presetVoiceName(selection.voice) : copy.chooseVoice);
  if (sample) return <div className={video.speaker} data-sample>
    <strong title={sample.name}>{text.imported}</strong>
    <AudioSourcePreview source={sample} label={copy.reference} kind="audio" errorLabel={copy.previewUnavailable}
      retryLabel={copy.retry} renderAudio={(url, onError) => <AudioTakePlayer compact label={copy.reference}
        locale={locale} copy={copy} source={url} seconds={sample.mediaFacts?.durationSec} onSourceError={onError} />} />
    <button type="button" onClick={onRemove} aria-label={copy.remove} title={copy.remove}><X size={16} aria-hidden /></button>
  </div>;
  if (selection.referenceRequired) return <div className={video.speaker}>
    <button type="button" aria-label={copy.backToVoices} title={copy.backToVoices} onClick={onRemove}>
      <ArrowLeft size={16} aria-hidden />
    </button>
    <strong>{text.imported}</strong>
    <button type="button" disabled={busy} onClick={onImport}>
      <Upload size={15} aria-hidden />{busy ? copy.loading : copy.import}
    </button>
  </div>;
  return <div className={video.speaker}>
    {voiceModel === 'seed-1.5' && <AudioVoiceTypes copy={copy} value={voiceGender} onChange={setVoiceGender} />}
    {audition.element}
    {character && <button className={video.listen} type="button" aria-pressed={Boolean(audition.playing)}
      aria-label={`${audition.playing ? copy.stop : text.freeListen} · ${character.name}`}
      onClick={() => void audition.audition(character.id)}>
      <AudioVoicePortrait name={character.name} /><Toggle size={14} fill="currentColor" aria-hidden />
    </button>}
    <button type="button" aria-haspopup="dialog" aria-label={label === copy.chooseVoice ? label : `${copy.voice} · ${label}`}
      disabled={busy} onClick={event => {
        audition.stop();
        setHost(event.currentTarget.closest('main'));
      }}>
      {label === copy.chooseVoice
        ? <><span className={video.longName}>{label}</span><span className={video.shortName}>{text.libraryLabel}</span></>
        : label}
      <ChevronDown size={15} aria-hidden />
    </button>
    {character && <small>{copy.genderLabels[character.gender]}</small>}
    <button type="button" disabled={busy} onClick={onImport}><Plus size={15} aria-hidden />{busy ? copy.loading : text.imported}</button>
    {audition.failed && <span role="status">{copy.previewUnavailable}</span>}
    {host && createPortal(<AudioVoiceCatalog locale={locale} copy={copy} voiceId={character?.id ?? ''}
      onClose={() => setHost(null)} onSelect={id => onChange(portraitVoiceSelection(selection, id))}
      onDirect={voiceModel === 'seed-1.5' ? undefined : filter => {
        const gender = filter || character?.gender || voiceGender;
        setVoiceGender(gender);
        onChange(directedVoiceSelection(selection, gender));
      }} />, host)}
  </div>;
}
