'use client';

import type { ReactNode } from 'react';
import { Check, Plus } from 'lucide-react';
import { AUDIO_INTENSITY_VALUES, type AudioIntensity } from '@/lib/audio-generation';
import { audioSoundtrackCopy } from '../_lib/audio-soundtrack-copy';
import styles from './audio-creation.module.css';
import video from './audio-soundtrack.module.css';

type Props = {
  source: ReactNode;
  speaker?: ReactNode;
  locale: string;
  voice: boolean;
  onVoice(value: boolean): void;
  music: boolean;
  onMusic(value: boolean): void;
  separate: boolean;
  onSeparate(value: boolean): void;
  intensity: AudioIntensity;
  onIntensity(value: AudioIntensity): void;
};

export function AudioSoundtrackConsole({source, speaker, locale, voice, onVoice, music, onMusic, separate, onSeparate, intensity, onIntensity}: Props) {
  const copy = audioSoundtrackCopy(locale);
  const levels = { subtle: copy.slow, standard: copy.balanced, intense: copy.strong };
  return <section className={`${styles.scene} ${video.console}`} aria-label={copy.effects}>
    <div className={styles.sceneImage} aria-hidden><span className={styles.artwork} style={{ backgroundPositionX: '75%' }}/></div>
    {source}
    <div className={video.layers} role="group" aria-label={copy.layers}>
      {([
        ['music', copy.music, music, onMusic],
        ['voice', copy.voice, voice, onVoice],
        ['track', copy.track, separate, onSeparate],
      ] as const).map(([key, label, active, choose]) => {
        const Icon = active ? Check : Plus;
        return <button type="button" key={key} id={`audio-video-${key}`}
          aria-pressed={active} onClick={() => choose(!active)}>
          <Icon size={15} strokeWidth={2} aria-hidden />{label}
        </button>;
      })}
    </div>
    {voice && speaker}
    <div className={video.effects}>
      <strong>{copy.effects}</strong>
      <label>
        <span className="sr-only">{copy.layerIntensity}</span>
        <select value={intensity} onChange={event => onIntensity(event.target.value as AudioIntensity)}>
          {AUDIO_INTENSITY_VALUES.map(id => <option key={id} value={id}>{levels[id]}</option>)}
        </select>
      </label>
      <span>{copy.sourceSound}</span>
    </div>
  </section>;
}
