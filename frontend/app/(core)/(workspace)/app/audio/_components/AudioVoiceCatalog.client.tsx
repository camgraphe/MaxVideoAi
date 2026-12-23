'use client';
import { useEffect, useRef, useState } from 'react';
import { Check, Pause, Play, SlidersHorizontal, X } from 'lucide-react';
import { AUDIO_ELEVEN_VOICES } from '@/lib/audio-eleven-voices';
import type { AudioCreationCopy } from '../_lib/audio-creation-copy';
import { AudioVoicePortrait } from './AudioVoicePortrait';
import { audioConsoleCopy } from '../_lib/audio-console-copy';
import { AudioVoiceTypes, type VoiceFilter } from './AudioVoiceTypes.client';
import styles from './audio-voice-catalog.module.css';

import { voiceCue } from '../_lib/audio-voice-cues';

export function AudioVoiceCatalog({ locale, copy, voiceId, initialFilter = '', onSelect, onDirect, onClose }: {
  locale: string; copy: AudioCreationCopy; voiceId: string; initialFilter?: VoiceFilter; onSelect(id: string): void; onDirect?(filter: VoiceFilter): void; onClose(): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const player = useRef<HTMLAudioElement>(null);
  const [query, setQuery] = useState('');
  const [accent, setAccent] = useState('');
  const [gender, setGender] = useState<VoiceFilter>(initialFilter);
  const [playing, setPlaying] = useState('');
  const [failed, setFailed] = useState('');
  const request = useRef({ sequence: 0 }).current;
  useEffect(() => {
    const modal = dialog.current;
    const audio = player.current;
    modal?.showModal();
    return () => {
      request.sequence++;
      audio?.pause();
      audio?.removeAttribute('src');
      audio?.load();
      modal?.close();
    };
  }, [request]);
  const stop = () => {
    request.sequence++;
    player.current?.pause();
    setPlaying('');
    setFailed('');
  };
  const audition = async (id: string) => {
    const audio = player.current;
    stop();
    if (!audio || playing === id) return;
    const version = request.sequence;
    audio.src = `/api/audio/voices/${id}/preview`;
    setPlaying(id);
    try { await audio.play(); }
    catch {
      if (request.sequence === version) { setFailed(id); setPlaying(''); }
    }
  };
  const matches = AUDIO_ELEVEN_VOICES.filter(voice => (!accent || voice.accent === accent)
    && (!gender || voice.gender === gender) && voice.name.toLowerCase().includes(query.trim().toLowerCase()));
  return <dialog className={styles.catalog} ref={dialog} aria-labelledby="voice-catalog-title"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <header>
      <div><h2 id="voice-catalog-title">{copy.compare}</h2><p>{audioConsoleCopy(locale).voiceHint}</p></div>
      <button type="button" aria-label={copy.close} onClick={onClose}><X size={19} aria-hidden /></button>
    </header>
    <div className={styles.filters}>
      <AudioVoiceTypes filter locale={locale} copy={copy} value={gender} onChange={value => { stop(); setGender(value); }} />
      <input type="search" aria-label={copy.searchVoice} placeholder={copy.searchVoice} value={query} onChange={event => { stop(); setQuery(event.target.value); }} />
      <select aria-label={copy.accent} value={accent} onChange={event => { stop(); setAccent(event.target.value); }}>
        <option value="">{copy.allAccents}</option>
        {Object.entries(copy.accentLabels).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
      </select>
    </div>
    <audio ref={player} preload="none" onPause={event => { if (event.currentTarget.paused) setPlaying(''); }} onEnded={stop} hidden />
    <ul className={styles.rows}>
      {!matches.length && <li role="status">{copy.noMatch}</li>}
      {matches.map(voice => {
        const active = playing === voice.id;
        const chosen = voice.id === voiceId;
        return <li key={voice.id} data-selected={chosen || undefined}>
          <button type="button" className={styles.play} aria-label={`${active ? copy.stop : copy.audition} ${voice.name}`}
            onClick={() => void audition(voice.id)}><AudioVoicePortrait name={voice.name} /><span>{active ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />}</span></button>
          <div><strong>{voice.name}</strong><p>{voiceCue(voice.name,locale)} · {copy.accentLabels[voice.accent]}</p>
            {failed === voice.id && <p role="status">{copy.previewUnavailable}</p>}
          </div>
          <button type="button" className={styles.choose} aria-pressed={chosen} aria-label={`${copy.select} ${voice.name}`}
            onClick={() => { stop(); onSelect(voice.id); onClose(); }}>{chosen ? <Check size={18} aria-hidden /> : copy.select}</button>
        </li>;
      })}
    </ul>
    {onDirect && <button className={styles.direct} type="button" title={[copy.voiceGender, copy.delivery, copy.voiceProfile].join(' · ')}
      onClick={() => { stop(); onDirect(gender); onClose(); }}>
      <SlidersHorizontal size={16} aria-hidden />{audioConsoleCopy(locale).shape[gender || 'all']}
    </button>}
  </dialog>;
}
