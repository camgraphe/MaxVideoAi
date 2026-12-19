'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Pause, Play, X } from 'lucide-react';
import styles from './studio-director.module.css';

const root = '/assets/studio/directing';
const references = [
  ['02-1-sol', 'Character in a blue jacket'],
  ['02-2-nova', 'Character in an orange suit'],
  ['02-3-metropole', 'City at night'],
  ['02-4-coupe', 'Two-seat car'],
] as const;

function useFilmPlayer(film: string, file: string) {
  const player = useRef<HTMLVideoElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [filmFailed, setFilmFailed] = useState(false);

  function openFilm() {
    if (!dialog.current?.open) dialog.current?.showModal();
    const video = player.current;
    if (!video) return;
    if (video.error) {
      setFilmFailed(false);
      video.load();
    }
    void video.play().catch(() => { if (video.error) setFilmFailed(true); });
  }

  const screen = (
    <dialog ref={dialog} className={styles.dialog} aria-label={film}
      onClose={() => player.current?.pause()}
      onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <div><button className={styles.dismiss} type="button" onClick={() => dialog.current?.close()} aria-label="Close video"><X size={20}/></button>
        <video ref={player} src={`${root}/${file}.mp4`} controls playsInline preload="none" aria-label={film}
          onError={() => setFilmFailed(true)}>
          <track kind="captions" label="English" srcLang="en" src={`${root}/${file}.en.vtt`} />
        </video>
        {filmFailed && <p role="alert">This video couldn’t play. <button type="button" onClick={openFilm}>Try again</button></p>}
      </div>
    </dialog>
  );
  return { screen, openFilm };
}

export function StudioShowcase() {
  const film = 'Every Floor';
  const { screen, openFilm } = useFilmPlayer(film, 'every-floor');
  const preview = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [interrupted, setInterrupted] = useState(false);
  const interacted = useRef(false);
  const thumbnail = useRef<HTMLButtonElement | null>(null);
  const active = picked === null ? null : references[picked];

  // Keep the poster and links available even when a device blocks inline video.
  useEffect(() => {
    const v = preview.current;
    if (!v) return;
    let disposed = false;
    function start() {
      if (!v || disposed || document.readyState !== 'complete' || !v.paused || v.ended || interacted.current) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      if ((navigator as Navigator & {connection?:{saveData?:boolean}}).connection?.saveData) return;
      if (!document.hidden && v.getBoundingClientRect().bottom > 0 && v.getBoundingClientRect().top < window.innerHeight) {
        v.muted = true;
        void v.play().catch(() => undefined);
      }
    }
    const ready = document.readyState === 'complete';
    if (ready) start();
    else window.addEventListener('load', start, { once: true });
    const onVisibility = () => { if (document.hidden) v.pause(); else start(); };
    document.addEventListener('visibilitychange', onVisibility);
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) v.pause();
      else start();
    });
    observer.observe(v);
    return () => {
      disposed = true;
      observer.disconnect();
      window.removeEventListener('load', start);
      document.removeEventListener('visibilitychange', onVisibility);
      v.pause();
    };
  }, []);

  function togglePreview() {
    const video = preview.current;
    if (!video) return;
    interacted.current = true;
    if (video.paused) void video.play().catch(() => setInterrupted(false));
    else video.pause();
  }

  function backToVideo() {
    setPicked(null);
    thumbnail.current?.focus({ preventScroll: true });
  }

  return <figure className={styles.media}>
    <div className={styles.stage}>
      <video ref={preview} muted playsInline preload="none" poster={`${root}/together.webp`}
            aria-label="A short, silent preview of Every Floor" onPlay={() => { setPlaying(true); setInterrupted(false); }}
            onPause={event => { setPlaying(false); setInterrupted(!event.currentTarget.ended); }}
            onEnded={() => { setPlaying(false); setInterrupted(false); }}>
            <source media="(max-width: 720px)" src={`${root}/arrival-s.mp4`} type="video/mp4" />
            <source src={`${root}/arrival.mp4`} type="video/mp4" />
          </video>
      {active ? <>
        <Image unoptimized key={active[0]} src={`${root}/${active[0]}.webp`} alt={active[1]} width={800} height={450} className={styles.chosen} />
        <button type="button" className={styles.screenAction} onClick={backToVideo}><ArrowLeft size={16}/>Back to video</button>
      </> : <>
        <button type="button" className={styles.fullFilm} onClick={() => {
          interacted.current = true;
          preview.current?.pause();
          openFilm();
        }} aria-label={`Play ${film} with sound`}>
          <span className={styles.screenAction}><Play size={14} fill="currentColor"/>Watch video<span>0:17</span></span>
        </button>
        {(playing || interrupted) && <button
          type="button" className={styles.round}
          aria-label={playing ? 'Pause preview' : 'Resume preview'}
          onClick={togglePreview}
        >{playing ? <Pause size={15} fill="currentColor"/> : <Play size={14} fill="currentColor"/>}</button>}
      </>}
    </div>
    <figcaption className={styles.refs}>
      <span>Reference images</span>
      <div role="group" aria-label="View the four source images">
        {references.map(([name, label], index) => <button key={name} type="button" aria-label={label} aria-pressed={picked === index}
          onClick={event => {
            interacted.current = true;
            thumbnail.current = event.currentTarget;
            preview.current?.pause();
            setPicked(picked === index ? null : index);
          }}>
          <Image unoptimized loading="eager" width={800} height={450} alt="" src={`${root}/${name}.webp`} />
        </button>)}
      </div>
    </figcaption>
    {screen}
  </figure>;
}
