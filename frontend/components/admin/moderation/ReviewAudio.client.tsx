'use client';

import { useRef, useState } from 'react';
import { ListMusic, Repeat2, SkipForward } from 'lucide-react';

export type Playback = 'once' | 'repeat' | 'sequence';
export type AudioTransition = { volume: number; muted: boolean; speed: number };
export type PlaybackControls = {
  playback: Playback;
  setPlayback: (mode: Playback) => void;
  nextTrack: (settings: AudioTransition) => void;
  consume: () => void;
  hasNext: boolean;
  continuation?: AudioTransition;
};

export function ReviewAudio({ url, label, onError, controls }: {
  url: string; label: string; onError: () => void; controls?: PlaybackControls;
}) {
  const ref = useRef<HTMLAudioElement>(null);
  const started = useRef(false);
  const [blocked, setBlocked] = useState(false);
  const [speed, setSpeed] = useState(controls?.continuation?.speed ?? 1);
  const playback = controls?.playback ?? 'once';
  function toggle(mode: Playback) {
    controls?.setPlayback(mode === playback ? 'once' : mode);
  }
  return <div className="review-audio">
    <strong><ListMusic size={19}/>{label}</strong>
    <audio ref={ref} controls preload="metadata" src={url} loop={playback === 'repeat'}
      aria-label={`Écouter · ${label}`} onError={onError} onPlay={() => setBlocked(false)}
      onLoadedMetadata={({ currentTarget: audio }) => {
        audio.playbackRate = speed;
        if (started.current || !controls?.continuation || playback !== 'sequence') return;
        started.current = true;
        controls.consume();
        audio.muted = controls.continuation.muted;
        audio.volume = controls.continuation.volume;
        if (document.hidden) return;
        void audio.play().catch(() => setBlocked(true));
      }}
      onEnded={({ currentTarget: audio }) => {
        if (playback === 'sequence' && controls?.hasNext && !document.hidden) {
          controls.nextTrack({ volume: audio.volume, muted: audio.muted, speed: audio.playbackRate });
        }
      }}/>
    <div className="review-audio-controls">
      <button type="button" aria-pressed={playback === 'repeat'} onClick={() => toggle('repeat')}><Repeat2 size={15}/>En boucle</button>
      <button type="button" aria-pressed={playback === 'sequence'} onClick={() => toggle('sequence')}
        disabled={!controls?.hasNext && playback !== 'sequence'} title="Lire les pistes suivantes de la liste chargée">
        <SkipForward size={15}/>Enchaîner
      </button>
      <select aria-label="Vitesse de lecture" value={speed} onChange={event => {
        const rate = Number(event.target.value);
        setSpeed(rate);
        if (ref.current) ref.current.playbackRate = rate;
      }}>
        {[.75, 1, 1.25, 1.5, 2].map(rate => <option value={rate} key={rate}>{rate.toLocaleString('fr-FR')}×</option>)}
      </select>
    </div>
    {blocked ? <small role="status">Appuie sur Lecture pour poursuivre.</small> : null}
  </div>;
}
