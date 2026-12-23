'use client';

import { AUDIO_VOICE_GENDER_VALUES, type AudioVoiceGender } from '@/lib/audio-generation';
import type { AudioCreationCopy } from '../_lib/audio-creation-copy';
import { audioConsoleCopy } from '../_lib/audio-console-copy';
import styles from './audio-voice-catalog.module.css';

export type VoiceFilter = AudioVoiceGender | '';

type Props = { copy: AudioCreationCopy; value: string } & (
  | { filter: true; locale: string; onChange(value: VoiceFilter): void }
  | { filter?: false; onChange(value: AudioVoiceGender): void }
);

/** Catalog filters never change the speaker. Only a directed voice uses the choice in a request. */
export function AudioVoiceTypes(props: Props) {
  const { copy, value } = props;
  return <div role="group" aria-label={copy.voiceGender} className={styles.voiceTypes} data-filter={props.filter || undefined}>
    {props.filter && <button type="button" aria-pressed={!value}
      onClick={() => props.onChange('')}>{audioConsoleCopy(props.locale).all}</button>}
    {AUDIO_VOICE_GENDER_VALUES.map(id => <button type="button" key={id}
      aria-pressed={value === id} onClick={() => props.onChange(id)}>{copy.genderLabels[id]}</button>)}
  </div>;
}
