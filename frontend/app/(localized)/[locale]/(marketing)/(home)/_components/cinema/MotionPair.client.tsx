'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Pause, Play } from 'lucide-react';
import { words, type Language } from './locale';
import { Link } from '@/i18n/navigation';
import type { motionClips } from './motion-clips';

export function MotionPair({ locale, clips }: Language & { clips: typeof motionClips }) {
  const t = words(locale);
  const one = useRef<HTMLVideoElement>(null);
  const two = useRef<HTMLVideoElement>(null);
  const attempt = useRef<symbol | null>(null);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [error, setError] = useState(false);

  const pause = useCallback(() => {
    attempt.current = null;
    one.current?.pause();
    two.current?.pause();
    setPlaying(false);
  }, []);

  async function toggle() {
    const a = one.current,
      b = two.current;
    if (!a || !b) return;
    if (playing) {
      pause();
      return;
    }
    const request = Symbol();
    attempt.current = request;
    if (error) {
      a.load();
      b.load();
      setError(false);
      setStarted(false);
    }
    if (a.ended || b.ended) a.currentTime = b.currentTime = 0;
    const offset = Math.min(a.currentTime, b.currentTime);
    setPlaying(true);
    try {
      // Start both loads inside the click. Keep the faster player on its first
      // frame until the slower player can play, even on a cold mobile connection.
      const prime = async (video: HTMLVideoElement, other: HTMLVideoElement) => {
        await video.play();
        if (request === attempt.current && other.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
          video.pause();
        }
      };
      await Promise.all([prime(a, b), prime(b, a)]);
      if (request !== attempt.current) return;
      if (a.paused || b.paused) {
        await Promise.all([a.play(), b.play()]);
        if (request !== attempt.current) return;
        // WebKit can count time spent waiting toward the held player's clock.
        a.currentTime = b.currentTime = offset;
      }
      setStarted(true);
    } catch (e) {
      if (request !== attempt.current) return;
      pause();
      if (!(e instanceof DOMException && e.name === 'AbortError')) setError(true);
    }
  }

  useEffect(() => {
    const el = one.current?.closest('section');
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) pause();
    });
    const check = () => {
      if (document.hidden) pause();
    };
    observer.observe(el);
    document.addEventListener('visibilitychange', check);
    return () => {
      attempt.current = null;
      observer.disconnect();
      document.removeEventListener('visibilitychange', check);
    };
  }, [pause]);

  const pose = {
    source: t(
      'A dancer balances on one foot in a sunlit studio.',
      'Une danseuse en équilibre sur un pied dans un studio ensoleillé.',
      'Una bailarina se sostiene sobre un pie en un salón iluminado por el sol.',
    ),
    result: t(
      'A woman in a red coat strikes the same pose on a cobbled street.',
      'Une femme en manteau rouge prend la même pose dans une rue pavée.',
      'Una mujer con abrigo rojo repite la pose en una calle empedrada.',
    ),
  };

  const player = (id: keyof typeof clips, label: string) => (
    <figure>
      <video
        src={clips[id].src}
        aria-label={label}
        ref={id === 'source' ? one : two}
        muted
        playsInline
        preload="none"
        onEnded={pause}
        onTimeUpdate={() => {
          const a = one.current,
            b = two.current;
          if (
            id === 'source' &&
            a &&
            b &&
            !a.paused &&
            !b.paused &&
            !a.seeking &&
            !b.seeking &&
            b.readyState >= 2 &&
            Math.abs(a.currentTime - b.currentTime) > 0.09
          ) {
            b.currentTime = a.currentTime;
          }
        }}
      />
      {(!started || error) && (
        <Image
          src={clips[id].poster}
          loading="lazy"
          width={clips[id].width}
          height={clips[id].height}
          sizes="(max-width: 760px) 50vw, 28vw"
          alt={pose[id]}
        />
      )}
      <figcaption>{label}</figcaption>
    </figure>
  );
  return (
    <section
      id="bring-your-video"
      className="mv-motion mv-sand"
      data-playing={playing}
      aria-labelledby="motion-title"
    >
      {player('source', t('Original footage', 'Vidéo originale', 'Video original'))}
      <div>
        <p className="mv-kicker" id="character-studio">
          {t('From video to character', 'De la vidéo au personnage', 'Del video al personaje')}
        </p>
        <h2 className="mv-heading" id="motion-title">
          {t('Your moves. Their performance.', 'Vos gestes. Son interprétation.', 'Tus movimientos. Su actuación.')}
        </h2>
        <p>
          {t('Film a gesture on your phone. ', 'Filmez un geste avec votre téléphone. ', 'Graba un gesto con tu celular. ')}
          <Link href="/tools/motion-transfer" prefetch={false}>
            Motion Transfer
          </Link>
          {t(
            ' applies that movement to a photo or a character from ',
            ' reproduit ce geste sur une photo ou un personnage créé dans ',
            ' aplica ese movimiento a una foto o a un personaje de ',
          )}
          <Link href="/tools/character-builder" prefetch={false}>
            Character Studio
          </Link>
          .
        </p>
        <div className="mv-actions mv-motion-primary">
          <button type="button" className="mv-action" onClick={toggle} aria-busy={playing && !started}>
            {playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
            {playing
              ? t('Pause', 'Pause', 'Pausar')
              : error
                ? t('Retry', 'Réessayer', 'Reintentar')
                : t('Play both clips', 'Lire les deux vidéos', 'Ver los dos videos')}
          </button>
          <Link className="mv-inline" href="/app/tools/motion-transfer" prefetch={false}>
            {t('Use my video', 'Utiliser ma vidéo', 'Usar mi video')} ↗
          </Link>
        </div>
        <div className="mv-actions">
          <Link className="mv-under" href="/app/tools/character-builder" prefetch={false}>
            {t('Create a character', 'Créer un personnage', 'Crear un personaje')}
          </Link>
          <Link className="mv-under" href="/app/tools/character-builder?mode=recast" prefetch={false}>
            {t('Recast a clip', 'Changer de personnage', 'Cambiar al protagonista')}
          </Link>
        </div>
        <small>Seedance 2.5 Flash · 8 s</small>
      </div>
      {player('result', t('Animated character', 'Personnage animé', 'Personaje animado'))}
    </section>
  );
}
