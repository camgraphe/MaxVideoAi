'use client';

import Image from 'next/image';
import { ideaCopy, type IdeaLocale } from '@/lib/studio/conversation-ideas';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Pause, Play, X } from 'lucide-react';
import styles from './studio-director.module.css';

const root = '/assets/studio/directing';
function filmReferences(locale: IdeaLocale) {
  const t = ideaCopy(locale);
  return [
    ['02-1-sol', t('Character in a blue jacket', 'Personnage en veste bleue', 'Personaje con chaqueta azul')],
    ['02-2-nova', t('Character in an orange suit', 'Personnage en combinaison orange', 'Personaje con traje naranja')],
    ['02-3-metropole', t('City at night', 'Ville de nuit', 'Ciudad de noche')],
    ['02-4-coupe', t('Two-seat car', 'Voiture deux places', 'Auto de dos asientos')],
  ] as const;
}

// A visitor can see two sections at once. Starting a film should silence the
// preceding one even when it is still visible behind the dialog.
export function StudioFilmGroup({ children }: { children: ReactNode }) {
  return <div className={styles.page} data-studio-director="" onPlayCapture={event => {
    const current = event.target;
    if (!(current instanceof HTMLVideoElement) || current.paused) return;
    for (const film of event.currentTarget.querySelectorAll('video')) {
      if (film === current || film.paused) continue;
      // The silent hero can restart on scroll. A chosen film always takes priority.
      if (current.hasAttribute('data-studio-preview')) {
        current.pause();
        return;
      }
      film.pause();
    }
  }}>{children}</div>;
}

function useFilmPlayer(film: string, file: string, locale: IdeaLocale) {
  const t = ideaCopy(locale);
  const player = useRef<HTMLVideoElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [filmFailed, setFilmFailed] = useState(false);

  function openFilm() {
    if (!dialog.current?.open) dialog.current?.showModal();
    const video = player.current;
    if (!video) return;
    // Closing a film and choosing it again starts the complete story.
    if (video.ended || video.currentTime) video.currentTime = 0;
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
      <div><button className={styles.dismiss} type="button" onClick={() => dialog.current?.close()} aria-label={t('Close video', 'Fermer la vidéo', 'Cerrar el video')}><X size={20}/></button>
        <video ref={player} src={`${root}/${file}.mp4`} controls playsInline preload="none" aria-label={film}
          onError={() => setFilmFailed(true)}>
          <track kind="captions" label={t('English','Français','Español')} srcLang={locale} src={`${root}/${file}.${locale}.vtt`} default={locale !== 'en'} />
        </video>
        {filmFailed && <p role="alert">{t('This video couldn’t play.', 'Lecture impossible.', 'No se pudo reproducir el video.')} <button type="button" onClick={openFilm}>{t('Try again', 'Réessayer', 'Reintentar')}</button></p>}
      </div>
    </dialog>
  );
  return { screen, openFilm };
}

const shorts = {
  'keep-it-down-live': { title: 'Keep It Down', duration: '0:30' },
  'let-them-hear-it': { title: 'Let Them Hear It', duration: '0:10' },
} as const;

export function StudioShortFilm({ file, locale }: { file: keyof typeof shorts; locale: IdeaLocale }) {
  const { title, duration } = shorts[file];
  const { screen, openFilm } = useFilmPlayer(title, file, locale);
  const t = ideaCopy(locale);
  return <figure className={styles.media}>
    <button className={styles.filmCover} type="button" onClick={openFilm} aria-haspopup="dialog"
      aria-label={t(`Play ${title} with sound, ${duration}`, `Voir ${title} avec le son, ${duration}`, `Ver ${title} con sonido, ${duration}`)}>
      <Image unoptimized src={`${root}/${file}.webp`} loading="lazy" width={1088} height={612} alt="" aria-hidden="true" />
      <span className={styles.filmBar}>
        <span className={styles.filmPlay}><Play size={16} fill="currentColor" aria-hidden/></span>
        <span>{title}</span><span>{duration}</span>
      </span>
    </button>
    {screen}
  </figure>;
}

export function StudioShowcase({ locale }: { locale: IdeaLocale }) {
  const t = ideaCopy(locale);
  const references = filmReferences(locale);
  const film = 'Every Floor';
  const { screen, openFilm } = useFilmPlayer(film, 'every-floor', locale);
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
      <video ref={preview} data-studio-preview="" muted playsInline preload="none" poster={`${root}/together.webp`}
            aria-label={t('A short, silent preview of Every Floor', 'Aperçu muet de Every Floor', 'Avance sin sonido de Every Floor')} onPlay={() => { setPlaying(true); setInterrupted(false); }}
            onPause={event => { setPlaying(false); setInterrupted(!event.currentTarget.ended); }}
            onEnded={() => { setPlaying(false); setInterrupted(false); }}>
            <source media="(max-width: 720px)" src={`${root}/arrival-s.mp4`} type="video/mp4" />
            <source src={`${root}/arrival.mp4`} type="video/mp4" />
          </video>
      {active ? <>
        <Image unoptimized key={active[0]} src={`${root}/${active[0]}.webp`} alt={active[1]} width={800} height={450} className={styles.chosen} />
        <button type="button" className={styles.screenAction} onClick={backToVideo}><ArrowLeft size={16}/>{t('Back to video', 'Retour à la vidéo', 'Volver al video')}</button>
      </> : <>
        <button type="button" className={styles.fullFilm} onClick={() => {
          interacted.current = true;
          preview.current?.pause();
          openFilm();
        }} aria-haspopup="dialog" aria-label={t(`Play ${film} with sound`, `Voir ${film} avec le son`, `Ver ${film} con sonido`)}>
          <span className={styles.screenAction}><Play size={14} fill="currentColor"/>{t('Watch video', 'Voir le film', 'Ver el corto')}<span>0:17</span></span>
        </button>
        {(playing || interrupted) && <button
          type="button" className={styles.round}
          aria-label={playing ? t('Pause preview', 'Suspendre l’aperçu', 'Pausar el avance') : t('Resume preview', 'Reprendre l’aperçu', 'Reanudar el avance')}
          onClick={togglePreview}
        >{playing ? <Pause size={15} fill="currentColor"/> : <Play size={14} fill="currentColor"/>}</button>}
      </>}
    </div>
    <figcaption className={styles.refs}>
      <span>{t('Reference images', 'Références', 'Referencias')}</span>
      <div role="group" aria-label={t('View the four source images', 'Voir les quatre images sources', 'Ver las cuatro imágenes de referencia')}>
        {references.map(([name, label], index) => <button key={name} type="button" aria-label={label} aria-pressed={picked === index}
          onClick={event => {
            interacted.current = true;
            thumbnail.current = event.currentTarget;
            preview.current?.pause();
            setPicked(picked === index ? null : index);
          }}>
          <Image unoptimized loading="eager" width={800} height={450} alt="" aria-hidden="true" src={`${root}/${name}.webp`} />
        </button>)}
      </div>
    </figcaption>
    {screen}
  </figure>;
}
