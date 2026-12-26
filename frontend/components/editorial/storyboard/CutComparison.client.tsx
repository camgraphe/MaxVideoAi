'use client';

import React, { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { PublicVideoPlayer } from '@/components/media/PublicVideoPlayer.client';
import { stills, type Language } from './copy';
import { pauseOtherFilms } from './Film.client';
import files from './sources.json';
import labels from './labels.json';
import edit from './edit-copy.json';

const tracks = [files.two, files.twoSound, files.twoVoice, files.twoEdit];

export function CutComparison({ locale, title, paragraphs }: {
  locale: Language; title: string; paragraphs: string[];
}) {
  const box = useRef<HTMLDivElement>(null);
  const [mix, setMix] = useState(0);
  const [captioned, setCaptioned] = useState(true);
  const [mounted, setMounted] = useState(false);
  const c = edit[locale];
  const limit = useRef<number | null>(null);
  const player = () => box.current?.querySelector('video');
  function captions(on: boolean) {
    setCaptioned(on);
    const track = player()?.textTracks[0];
    if (track) track.mode = on ? 'showing' : 'disabled';
  }
  function play(next: number, from?: number, until?: number) {
    const current = player();
    const keepTime = current && !current.paused && limit.current === null && mix !== next &&
      (mix < 2) === (next < 2);
    const start = from ?? (keepTime ? current.currentTime : 0);
    current?.pause();
    if (mix !== next) flushSync(() => setMix(next));
    const video = player();
    if (!video) return;
    if (current) { video.muted = current.muted; video.volume = current.volume; }
    limit.current = until ?? null;
    if (start || video.readyState) video.currentTime = start;
    if (next === 2) captions(captioned);
    const { top, bottom } = video.getBoundingClientRect();
    if (top < 70 || bottom > innerHeight) video.scrollIntoView({ block: 'center', behavior: 'instant' });
    void video.play().catch(() => { if (video === player() && video.paused) limit.current = null; });
  }

  useEffect(() => {
    const video = player();
    if (!mounted || !video) return;
    let animation = 0;
    const tick = () => {
      cancelAnimationFrame(animation);
      if (limit.current == null || video.paused) return;
      if (video.currentTime >= limit.current && !video.seeking) {
        const finish = limit.current;
        limit.current = null;
        video.pause();
        video.currentTime = finish;
      } else animation = requestAnimationFrame(tick);
    };
    const manual = () => { limit.current = null; };
    video.addEventListener('playing', tick);
    video.addEventListener('pointerdown', manual);
    video.addEventListener('keydown', manual);
    video.addEventListener('timeupdate', tick);
    if (!video.paused) tick();
    return () => {
      cancelAnimationFrame(animation);
      video.removeEventListener('playing', tick);
      video.removeEventListener('pointerdown', manual);
      video.removeEventListener('keydown', manual);
      video.removeEventListener('timeupdate', tick);
    };
  }, [mix, mounted]);

  return <details className="sb-fold" id="trim" onToggle={event => {
    if (event.currentTarget.open) setMounted(true);
    else player()?.pause();
  }}>
    <summary>{title}</summary>
    <div id="short" className="sb-edit">
      <figure>
        <div ref={box} className="sb-film sb-portrait" onPlayCapture={pauseOtherFilms}>
          {mounted && <PublicVideoPlayer key={mix} src={tracks[mix]} locale={locale}
            poster={stills + 'cut-cover.webp'} title={c.versions[mix]}>
            {mix === 2 && <track kind="captions" label={c.language} srcLang={locale}
              src={stills + 'voice-' + locale + '.vtt'} default={captioned} />}
          </PublicVideoPlayer>}
        </div>
        <figcaption className="sb-actions">
          {mix === 2 && <button type="button" className="sb-link" aria-pressed={captioned}
            onClick={() => captions(!captioned)}>{c.cc}</button>}
          <a href={tracks[mix]} target="_blank" rel="noopener noreferrer">{labels[locale].viewFile} ↗</a>
        </figcaption>
      </figure>
      <div className="sb-edit-pick">
        <div className="sb-edit-title" aria-hidden="true">
          <span>24 FPS</span>
          <div>{title}</div>
        </div>
        <div className="sb-switch" role="group" aria-label={c.choose}>
          {c.versions.map((name, i) => <button key={i} type="button" aria-pressed={mix === i}
            onClick={() => play(i)}>{name}</button>)}
        </div>
        <p aria-live="polite">{c.notes[mix]}</p>
      </div>
      <div className="sb-edit-copy">
        <p>{paragraphs[0]}</p>
        <div className="sb-cut-controls" role="group" aria-label={labels[locale].switcher}>
          <button type="button" className="sb-btn sb-pale" onClick={() => play(1, 7.36, 12.58)}>{c.before} ↻</button>
          <button type="button" className="sb-btn" onClick={() => play(3, 4.52, 8.48)}>{c.after} ↻</button>
          <small>{c.effects}</small>
        </div>
        {paragraphs.slice(1).map(text => <p key={text}>{text}</p>)}
        <a className="sb-link" href="#inspect">{c.comparePanels} ↓</a>
      </div>
    </div>
  </details>;
}
