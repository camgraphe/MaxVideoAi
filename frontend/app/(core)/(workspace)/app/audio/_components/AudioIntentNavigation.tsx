'use client';
import { useEffect, useState } from 'react';
import { audioSoundGuide } from '../_lib/audio-sound-guide';
import type { AudioCreationIntent } from '@/lib/audio-creation';
import type { AudioCreationCopy } from '../_lib/audio-creation-copy';
import styles from './audio-creation.module.css';


export function AudioIntentNavigation({ intent, copy, locale, pathname, onChoose }: {
  locale: string; intent: AudioCreationIntent | 'video'; copy: AudioCreationCopy; pathname: string; onChoose(intent: AudioCreationIntent): void;
}) {
  const [lastMusic, setLastMusic] = useState<'music' | 'song'>('music');
  useEffect(() => { if (intent === 'music' || intent === 'song') setLastMusic(intent); }, [intent]);
  const music = audioSoundGuide(locale);
  const videoLabel = intent === 'sfx' ? copy.videoTiming : copy.video;
  return <nav className={styles.intents} aria-label={copy.title}>
    {(['voice', 'music', 'sfx', 'ambience'] as const).map(key =>
      <button type="button" className={styles.intent} key={key} aria-pressed={intent === key || (intent === 'song' && key === 'music')}
        title={key === 'music' ? `${music.instrumental} · ${music.withVocals}` : copy.intents[key][1]}
        onClick={() => onChoose(key === 'music' ? lastMusic : key)}>
        {key === 'music' ? music.arrangement : copy.intents[key][0]}
      </button>)}
    <a className={styles.videoIntent} aria-current={intent === 'video' ? 'page' : undefined} href={`${pathname}?intent=video`} aria-label={videoLabel} title={videoLabel}>
      <span>{videoLabel}</span><span>{copy.videoShort}</span>
    </a>
  </nav>;
}
