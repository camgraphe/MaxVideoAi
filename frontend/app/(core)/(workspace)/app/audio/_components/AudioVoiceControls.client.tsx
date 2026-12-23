'use client';
import { type RefObject, type MutableRefObject } from 'react';
import { ArrowLeft } from 'lucide-react';
import { acceptsVoiceSample } from '@/lib/audio-generation';
import type { AudioCreationDraft } from '@/lib/audio-creation';
import type { AudioCreationCopy } from '../_lib/audio-creation-copy';
import { AudioSourcePreview } from './AudioSourcePreview.client';
import { AudioTakePlayer } from './AudioTakePlayer.client';
import { AudioVoiceSettings } from './AudioVoiceSettings';
import styles from './audio-creation.module.css';

type Props = {
  focusImport:MutableRefObject<boolean>;
  draft: AudioCreationDraft; locale: string; copy: AudioCreationCopy; input: RefObject<HTMLInputElement>;
  onChange(patch: Partial<AudioCreationDraft>): void; onFile(file: File): void; uploading: boolean; onLibrary(): void;
  assistanceEnabled: boolean;
};

export function AudioVoiceControls({ draft, locale, copy, input, onChange, onFile, uploading, onLibrary, assistanceEnabled, focusImport }: Props) {
  const supportsSample = acceptsVoiceSample(draft.voiceModel);
  const usingSample = Boolean(draft.reference || draft.referenceRequired);
  const qwen = draft.voiceModel === 'qwen3-1.7b';
  return <>
    <div className={styles.controls}>
    {supportsSample ? <div className={styles.reference} data-loaded={!!draft.reference || undefined}>
      <input ref={input} type="file" accept="audio/mpeg,audio/wav,.mp3,.wav" hidden tabIndex={-1}
        onChange={event => { const file = event.target.files?.[0]; if (file) onFile(file); event.target.value = ''; }} />
      {usingSample && !draft.reference ? <button type="button" onClick={() => {
        onChange({ voiceModel: draft.catalogVoiceModel ?? 'eleven-v4', referenceRequired: false });
      }}><ArrowLeft size={16} aria-hidden />{copy.backToVoices}</button> : null}
      {draft.reference ? <div className={styles.sampleLine}>
        <strong>{assistanceEnabled ? 'Audio 1' : draft.reference.name}</strong>
        <AudioSourcePreview source={draft.reference} kind="audio" label={copy.reference} errorLabel={copy.previewUnavailable}
          retryLabel={copy.retry} renderAudio={(url, onError) => <AudioTakePlayer compact label={copy.reference}
            locale={locale} copy={copy} source={url} seconds={draft.reference?.mediaFacts?.durationSec} onSourceError={onError} />} />
        <button type="button" onClick={() => onChange({ reference: null, referenceRequired: false })}>{copy.remove}</button>
      </div> : <div className={styles.referenceSources}>
        {!usingSample && <span>{copy.sameVoice}</span>}
        <button type="button" ref={button => {
          if (button && focusImport.current) { focusImport.current = false; button.focus(); }
        }} disabled={uploading} onClick={() => input.current?.click()}>{uploading ? copy.loading : copy.import}</button>
        <button type="button" onClick={onLibrary}>{copy.library}</button>
      </div>}
      {!draft.reference && <p>{draft.voiceModel === 'seed' ? copy.referenceHint : copy.sampleHint}</p>}
      {qwen && usingSample && <p>{copy.encoding}</p>}
    </div> : null}
    {draft.voiceModel === 'seed' && draft.voice !== 'default' && !usingSample ? <div className={styles.voicePreview}>
      <span>{copy.preview}</span><audio key={draft.voice} aria-label={copy.preview} controls preload="none" src={`/assets/audio/seed-audio/${draft.voice}.mp3`} />
    </div> : null}
    <AudioVoiceSettings draft={draft} locale={locale} copy={copy} onChange={onChange} />
    </div>
  </>;
}
