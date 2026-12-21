'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pause, Play, RotateCcw, VolumeX } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';

const labels = {
  fr: { play: 'Lire les deux', pause: 'Mettre en pause', restart: 'Relire depuis le début', muted: 'Sans son', error: 'Lancez chaque vidéo séparément avec son bouton de lecture.' },
  en: { play: 'Play both', pause: 'Pause both', restart: 'Replay from the start', muted: 'Muted', error: 'Use the play button on each video to watch them separately.' },
  es: { play: 'Reproducir ambos', pause: 'Pausar ambos', restart: 'Volver al inicio', muted: 'Sin sonido', error: 'Usa el botón de reproducción de cada video para verlos por separado.' },
};

export function ComparePairPlayer({ children, locale, portrait }: {
  children: ReactNode;
  locale: AppLocale;
  portrait: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const attempt = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const text = labels[locale];
  const players = () => Array.from(root.current?.querySelectorAll('video') ?? []);
  const update = () => setPlaying(players().some(video => !video.paused));

  // Issue both native play requests in the user gesture. Each PublicVideoPlayer
  // still owns its source, quality choice, visibility checks and retries.
  async function toggle(restart: boolean) {
    const pair = players();
    const id = ++attempt.current;
    setFailed(false);
    if (!restart && pair.some(video => !video.paused)) {
      pair.forEach(video => video.pause());
      return;
    }
    const start = restart || pair.some(video => video.ended) ? 0 : Math.min(...pair.map(video => video.currentTime));
    const frames = pair.map(video => video.getBoundingClientRect());
    if (frames.some(frame => frame.top < 65 || frame.bottom > window.innerHeight)) {
      root.current?.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
    try {
      await Promise.all(pair.map(video => {
        video.muted = true;
        if (video.currentTime !== start) video.currentTime = start;
        return video.play();
      }));
      if (id !== attempt.current || pair.some(video => video.paused || video.seeking)) return;
      const earliest = Math.min(...pair.map(video => video.currentTime));
      for (const video of pair) {
        if (video.currentTime - earliest > 0.15) video.currentTime = earliest;
      }
    } catch (error) {
      if (id !== attempt.current || !root.current || (error instanceof DOMException && error.name === 'AbortError')) return;
      pair.forEach(video => video.pause());
      setFailed(true);
    }
  }

  return (
    <div className={portrait ? 'compare-films is-portrait' : 'compare-films'} ref={root}
      onPlay={update} onPause={update} onEnded={update}>
      {children}
      <div className="compare-transport">
        <button type="button" onClick={() => void toggle(false)}>
          {playing ? <Pause size={15} fill="currentColor" aria-hidden /> : <Play size={15} fill="currentColor" aria-hidden />}
          {playing ? text.pause : text.play}
          {!playing && <><VolumeX size={15} aria-hidden /><span className="sr-only">{text.muted}</span></>}
        </button>
        <button type="button" title={text.restart} aria-label={text.restart} onClick={() => void toggle(true)}>
          <RotateCcw size={17} aria-hidden />
        </button>
        {failed && <p role="status">{text.error}</p>}
      </div>
    </div>
  );
}

// The shared URL can point into a collapsed list before Next finishes hydrating.
export function CompareAdditionalExamples({ children }: { children: ReactNode }) {
  const list = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const reveal = () => {
      const target = document.getElementById(window.location.hash.slice(1));
      if (!target || !list.current || target.parentElement !== list.current) return;
      list.current.open = true;
      target.scrollIntoView({ block: 'start', behavior: 'instant' });
    };
    reveal();
    window.addEventListener('hashchange', reveal);
    return () => window.removeEventListener('hashchange', reveal);
  }, []);
  return <details ref={list} className="compare-screenings">{children}</details>;
}
