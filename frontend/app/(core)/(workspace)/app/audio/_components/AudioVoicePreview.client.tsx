'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pause, Play, Search, Check } from 'lucide-react';
import { AUDIO_ELEVEN_VOICES } from '@/lib/audio-eleven-voices';
import type { AudioCreationCopy } from '../_lib/audio-creation-copy';
import { audioConsoleCopy } from '../_lib/audio-console-copy';
import { voiceCue } from '../_lib/audio-voice-cues';
import { AudioVoicePortrait } from './AudioVoicePortrait';
import { AudioVoiceTypes, type VoiceFilter } from './AudioVoiceTypes.client';
import styles from './audio-voice-catalog.module.css';

const featured = ['Brian', 'Alice', 'Chris', 'Matilda', 'Jessica', 'Daniel', 'Lily'];
const voices = [...AUDIO_ELEVEN_VOICES].sort((a,b) => {
  const order = (name:string) => featured.includes(name) ? featured.indexOf(name) : featured.length;
  return order(a.name) - order(b.name);
});

/** A single channel for the large portrait and the casting list, independent of the draft. */
export function useVoiceAudition(voiceId?:string) {
  const player = useRef<HTMLAudioElement>(null);
  const request = useRef({ sequence: 0 }).current;
  const [playing, setPlaying] = useState('');
  const [failed, setFailed] = useState('');
  const source = voiceId ? `/api/audio/voices/${voiceId}/preview` : undefined;
  useEffect(() => {
    const audio = player.current;
    setPlaying('');
    setFailed('');
    if (audio && source && audio.getAttribute('src') !== source) audio.setAttribute('src', source);
    return () => { request.sequence++; audio?.pause(); audio?.removeAttribute('src'); audio?.load(); };
  }, [source, request]);
  const stop = () => {
    request.sequence++;
    player.current?.pause();
    setPlaying('');
    setFailed('');
  };
  const audition = async (id: string) => {
    const audio = player.current;
    if (!audio) return;
    if (playing === id) { stop(); return; }
    const version = ++request.sequence;
    audio.pause();
    audio.src = `/api/audio/voices/${id}/preview`;
    setPlaying(id);
    setFailed('');
    try { await audio.play(); }
    catch {
      if (request.sequence === version) { setFailed(id); setPlaying(''); }
    }
  };
  return { playing, failed, stop, audition, element: source && <audio ref={player} hidden preload="none" src={source} onPause={event => {
    if (event.currentTarget.paused) setPlaying('');
  }} onEnded={() => setPlaying('')} /> };
}

export function AudioVoicePreview({ voiceId, locale, copy, onSelect, audition, history, onCompare }: {
  voiceId?: string; locale: string; copy: AudioCreationCopy; onSelect(id:string): void;
  audition: ReturnType<typeof useVoiceAudition>; history?:ReactNode; onCompare(filter: VoiceFilter):void;
}) {
  const [view, setView] = useState<'voices'|'takes'>('voices');
  const [filter, setFilter] = useState<VoiceFilter>('');
  const matching = filter ? voices.filter(voice => voice.gender === filter) : voices;
  const text = audioConsoleCopy(locale);
  const casting = Boolean(voiceId && (view === 'voices' || !history));
  if (!history && !voiceId) return null;
  return <aside className={styles.rail} data-casting={casting || undefined} aria-label={casting ? copy.chooseVoice : copy.history}>
    <div className={styles.railTop}>
      {voiceId && <button type="button" aria-pressed={casting} onClick={() => setView('voices')}>{text.castingTab}</button>}
      {history && <button type="button" aria-pressed={!casting} onClick={() => { audition.stop(); setView('takes'); }}>{text.takes}</button>}
      {casting && <button type="button" className={styles.compare} aria-label={copy.compare} title={copy.compare}
        onClick={() => onCompare(filter)}><Search size={16} aria-hidden /><span>{matching.length}</span></button>}
    </div>
    {casting && voiceId && <>
      <AudioVoiceTypes filter locale={locale} copy={copy} value={filter}
        onChange={value => { audition.stop(); setFilter(value); }} />
      <div className={styles.casting} role="group" aria-label={copy.chooseVoice} key={filter}>
        {matching.map(voice => {
          const current = voice.id === voiceId;
          const active = audition.playing === voice.id;
          const Toggle = active ? Pause : Play;
          return <div key={voice.id} className={styles.artist} data-selected={current || undefined}>
            <button type="button" className={styles.person} aria-pressed={current}
              aria-label={`${copy.select} ${voice.name}`} title={`${voice.name} · ${copy.accentLabels[voice.accent]}`}
              onClick={() => onSelect(voice.id)}>
              <AudioVoicePortrait name={voice.name} />
              <span><strong>{voice.name}{current && <Check size={14} strokeWidth={2.5} aria-hidden />}</strong>
                <small>{voiceCue(voice.name,locale)}</small></span>
            </button>
            <button type="button" className={styles.listen} aria-label={`${active ? copy.stop : copy.audition} ${voice.name}`}
              aria-pressed={active} title={`${text.freeListen} · ${voice.name}`} onClick={() => void audition.audition(voice.id)}>
              <Toggle size={15} strokeWidth={1.4} fill="currentColor" aria-hidden />
            </button>
          </div>;
        })}
        <p>{text.voiceHint}</p>
      </div>
    </>}
    {history && <div hidden={casting} className={styles.tracks}>{history}</div>}
  </aside>;
}
