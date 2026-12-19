'use client';

import Image from 'next/image';
import { ideaCopy, type IdeaLocale } from '@/lib/studio/conversation-ideas';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { ChevronLeft, ChevronRight, LayoutGrid, Play } from 'lucide-react';
import css from './studio-storyboard.module.css';

const root = '/assets/studio/directing/forty';
function movieChapters(locale: IdeaLocale) {
  const t = ideaCopy(locale);
  return [
    { title: t('The brief', 'La demande', 'El encargo'), frame: 0, time: '0:00' },
    { title: t('The prototype', 'Le prototype', 'El prototipo'), frame: 96, time: '0:04' },
    { title: t('The pitch', 'La présentation', 'La propuesta'), frame: 346, time: '0:14' },
    { title: t('The answer', 'La réponse', 'La respuesta'), frame: 504, time: '0:21' },
  ] as const;
}
const frameRate = 24;

// The chapter grid illustrates an existing short. A single continuous master
// keeps its original sound and avoids four decoder resets during playback.
export function StudioStoryboard({ locale }: { locale: IdeaLocale }) {
  const t = ideaCopy(locale);
  const scenes = movieChapters(locale);
  const film = useRef<HTMLVideoElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const back = useRef<HTMLButtonElement>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const open = selected !== null;

  useEffect(() => {
    const video = film.current;
    if (!video || !open) return;
    back.current?.focus({ preventScroll: true });
    const pauseOnLeave = () => { if (document.hidden) video.pause(); };
    const observer = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) video.pause(); });
    observer.observe(video);
    document.addEventListener('visibilitychange', pauseOnLeave);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', pauseOnLeave);
      video.pause();
    };
  }, [open]);

  function play(index: number) {
    const video = film.current;
    if (!video || !scenes[index]) return;
    if (video.error) video.load();
    setFailed(false);
    setSelected(index);
    video.currentTime = scenes[index].frame / frameRate;
    void video.play().catch(() => { if (video.error) setFailed(true); });
  }

  function start(event: MouseEvent<HTMLButtonElement>, index: number) {
    trigger.current = event.currentTarget;
    play(index);
  }

  function showBoard() {
    film.current?.pause();
    setSelected(null);
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  }

  function follow(video: HTMLVideoElement) {
    if (!open || video.seeking || video.readyState < 2) return;
    const frame = Math.round(video.currentTime * frameRate);
    const active = scenes.reduce((last, scene, i) => scene.frame <= frame ? i : last, 0);
    if (active !== selected) setSelected(active);
  }

  return <figure className={css.board} aria-label={t('Forty, a short film in four scenes', 'Forty, un court métrage en quatre scènes', 'Forty, un cortometraje en cuatro escenas')}
    onKeyDown={event => { if (open && event.key === 'Escape') showBoard(); }}>
    <div className={css.frame}>
      <div className={css.grid} hidden={open}>
        {scenes.map(({frame, title, time}, i) => <button key={frame} type="button"
          aria-label={`${t('Play scene', 'Voir la scène', 'Ver escena')} ${i+1}, ${title}, ${time}`} onClick={e => start(e, i)}>
          <Image unoptimized loading="lazy" src={root + '-' + (i+1) + '.webp'} width={672} height={378} alt="" aria-hidden="true" />
          <span className={css.number}>0{i+1}</span>
          <span className={css.time}><Play size={11} fill="currentColor"/>{time}</span>
        </button>)}
      </div>
      <video ref={film} hidden={!open} playsInline controls preload="none" aria-label="Forty" src={root+'.mp4'}
        onTimeUpdate={e => follow(e.currentTarget)} onSeeked={e => follow(e.currentTarget)}
        onError={() => setFailed(true)}>
        <track kind="captions" label={t('English','Français','Español')} srcLang={locale} src={root+'.'+locale+'.vtt'} default={locale !== 'en'}/>
      </video>
      {open && failed && <button className={css.retry} onClick={() => play(selected)} type="button">{t('Try again','Réessayer','Reintentar')}</button>}
    </div>
    <figcaption className={css.footer}>
      {open ? <>
        <button type="button" ref={back} onClick={showBoard}><LayoutGrid size={15}/>Storyboard</button>
        <div className={css.nav}>
          <button type="button" disabled={selected===0} onClick={() => play(selected-1)} aria-label={t('Previous scene', 'Scène précédente', 'Escena anterior')}><ChevronLeft size={17}/></button>
          <span aria-live="polite">{t('Scene','Scène','Escena')} {selected+1} {t('of','sur','de')} {scenes.length}</span>
          <button type="button" disabled={selected===scenes.length-1} onClick={() => play(selected+1)} aria-label={t('Next scene', 'Scène suivante', 'Escena siguiente')}><ChevronRight size={17}/></button>
        </div>
      </> : <>
        <button type="button" onClick={e => start(e, 0)}><Play size={14} fill="currentColor"/>{t('Watch film','Voir le film','Ver el corto')} <span>0:32</span></button>
        <span>Forty · {t('4 scenes','4 scènes','4 escenas')}</span>
      </>}
    </figcaption>
  </figure>;
}
