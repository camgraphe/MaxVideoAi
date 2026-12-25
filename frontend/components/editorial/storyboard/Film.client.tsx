'use client';

import React, { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { PublicVideoPlayer } from '@/components/media/PublicVideoPlayer.client';
import labels from './labels.json';
import files from './sources.json';
import { stills, type Language } from './copy';

type FilmIndex = 0 | 1;
export const cuts = [
  [[0, 49, 85, 120, 145, 193, 241], [0, 48, 84, 119, 133, 169, 216]],
  [[0, 45, 83, 119, 152, 189, 235, 282, 320, 357, 389, 429, 481], [0, 34, 65, 88, 112, 139, 183, 219, 244, 269, 309, 360]],
] as const;
const paths = [[files.one, files.oneEdit], [files.two, files.twoEdit]];

/** Each boundary is the measured zero-based first frame, at 24 fps. */
export function useFilm(index: FilmIndex) {
  const box = useRef<HTMLDivElement>(null);
  const [edit, setEdit] = useState(false);
  const [started, setStarted] = useState(false);
  const [shot, setShot] = useState(index === 0 ? 0 : 1);
  const finish = useRef<number | null>(null);
  const boundaries: readonly number[] = cuts[index][edit ? 1 : 0];
  const src = paths[index][edit ? 1 : 0];
  const node = () => box.current?.querySelector('video');
  function play(edited = false, first = 0, last?: number) {
    const current = node();
    const muted = current?.muted;
    const volume = current?.volume;
    current?.pause();
    if (edit !== edited) flushSync(() => setEdit(edited));
    const video = node();
    if (!video) return;
    if (muted !== undefined) video.muted = muted;
    if (volume !== undefined) video.volume = volume;
    const bounds = video.getBoundingClientRect();
    if (bounds.top < 78 || bounds.bottom > window.innerHeight - 14) {
      video.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
    finish.current = last ?? null;
    if (first || video.readyState) video.currentTime = first / 24;
    setStarted(true);
    void video.play().catch(() => {
      if (node() === video && video.paused) { finish.current = null; setStarted(false); }
    });
  }

  function panel(number: number) {
    const marks: readonly number[] = cuts[index][0];
    if (number < 1 || number >= marks.length) return;
    play(false, marks[number - 1], marks[number] - 1);
  }

  useEffect(() => {
    const video = node();
    if (!video) return;
    let animation = 0;
    const refresh = () => {
      const current = Math.floor(video.currentTime * 24 + 0.001);
      const stopAt = finish.current;
      if (stopAt != null && current >= stopAt && !video.seeking) {
        finish.current = null;
        video.pause();
        video.currentTime = stopAt / 24;
      }
      const frame = stopAt == null ? current : Math.min(stopAt, current);
      let active = 1;
      while (active < boundaries.length - 1 && frame >= boundaries[active]) active++;
      // The short edit skips shot 6. Keep the original panel numbers.
      setShot(index === 1 && edit && active >= 6 ? active + 1 : active);
    };
    const tick = () => {
      refresh();
      if (!video.paused && !video.ended) animation = requestAnimationFrame(tick);
    };
    const start = () => {
      setStarted(true);
      cancelAnimationFrame(animation);
      animation = requestAnimationFrame(tick);
    };
    const release = () => { finish.current = null; };
    const reset = () => { release(); setStarted(false); };
    video.addEventListener('play', start);
    video.addEventListener('timeupdate', refresh);
    video.addEventListener('seeked', refresh);
    video.addEventListener('pointerdown', release);
    video.addEventListener('keydown', release);
    video.addEventListener('ended', reset);
    if (!video.paused) start();
    return () => {
      cancelAnimationFrame(animation);
      video.removeEventListener('play', start);
      video.removeEventListener('timeupdate', refresh);
      video.removeEventListener('seeked', refresh);
      video.removeEventListener('pointerdown', release);
      video.removeEventListener('keydown', release);
      video.removeEventListener('ended', reset);
    };
  }, [boundaries, edit, index]);

  return { index, box, src, shot, started, edit, play, panel };
}

export type Playback = ReturnType<typeof useFilm>;

export function pauseOtherFilms(event: React.SyntheticEvent<HTMLDivElement>) {
  const video = event.target;
  if (!(video instanceof HTMLVideoElement) || video.paused) return;
  event.currentTarget.closest('.sb-article')?.querySelectorAll('video').forEach(sibling => {
    if (sibling !== video && !sibling.paused) sibling.pause();
  });
}

export function Film({ film, locale, onStart }: { film: Playback; locale: Language; onStart?: () => void }) {
  const c = labels[locale];
  const portrait = film.index === 1;
  return <div ref={film.box} className={portrait ? 'sb-film sb-portrait' : 'sb-film'} onPlayCapture={pauseOtherFilms}>
    <PublicVideoPlayer key={film.src} src={film.src} locale={locale} surface="academy"
      title={'HappyWan · ' + (portrait ? '9:16' : '16:9') + ' · ' + (film.edit ? c.film : c.raw)}
      poster={stills + (portrait ? 'vertical-start.webp' : onStart ? 'pit-start.webp' : 'pit-chief.webp')} />
    {!film.started && <button className="sb-play" type="button" aria-label={onStart ? c.shot + ' 1' : portrait ? c.watch : c.replay}
      onClick={onStart ?? (() => film.play(film.edit))}>
      <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden><path fill="currentColor" d="M8 3L27 15 8 27Z" /></svg>
    </button>}
  </div>;
}
