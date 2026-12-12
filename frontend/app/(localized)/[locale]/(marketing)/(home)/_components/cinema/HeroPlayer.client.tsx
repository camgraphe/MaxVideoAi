'use client';

import { useEffect, type ReactNode } from 'react';
import Image from 'next/image';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { useHeroVideoPlayback } from '@/components/marketing/home/useHeroVideoPlayback';
import { HomeLcpPoster } from '@/components/marketing/home/HomeLcpPoster';
import type { heroCopy } from './locale';
import type { Film } from './reel';

export function HeroPlayer({ films, quotes, copy }: {
  films: Film[]; quotes: ReactNode[]; copy: ReturnType<typeof heroCopy>;
}) {
  const player = useHeroVideoPlayback(films);
  const { selected: film, selectedIndex, playbackAttempt, isPlaying, status } = player;
  // On automatic advance, keep the frozen outgoing frame in its original composition.
  const visibleFilm = player.hasTransitionFrame ? films[(selectedIndex + films.length - 1) % films.length] : film;
  const Icon = isPlaying ? Pause : status === 'error' ? RotateCcw : Play;

  useEffect(() => {
    const header = document.querySelector<HTMLElement>('.marketing-site > header');
    if (!header) return;
    const sync = () => header.toggleAttribute('data-home-scrolled', window.scrollY > 24);
    sync();
    window.addEventListener('scroll', sync, { passive: true });
    return () => {
      window.removeEventListener('scroll', sync);
      header.removeAttribute('data-home-scrolled');
    };
  }, []);

  return (
    <>
      <div className="mv-film" ref={player.playerRef} data-framing={visibleFilm.framing} data-hold={player.hasTransitionFrame || undefined}>
        {selectedIndex === 0 ? <HomeLcpPoster alt={film.alt} desktop={film.poster} mobile={film.mobile} /> :
          <img alt={film.alt} src={film.poster} width={1440} height={810} />}
        <canvas aria-hidden ref={player.transitionCanvasRef} hidden={!player.hasTransitionFrame} />
        {player.shouldLoadVideo && playbackAttempt && (
          <video ref={player.videoRef} key={`${film.id}:${playbackAttempt.id}`}
            aria-label={film.title} style={{ opacity: player.isFrameReady ? 1 : 0 }}
            playsInline muted={player.isMuted} preload={player.canAutoplay ? 'metadata' : 'auto'} {...player.mediaHandlers}>
            <source src={playbackAttempt.rendition.src} type="video/mp4" onError={player.onSourceError} />
          </video>
        )}
      </div>
      <div className="mv-shelf" id="model-brands">
        <div className="mv-film-actions">
          <button type="button" onClick={player.handlePlayToggle} aria-busy={status === 'loading'}>
            <Icon aria-hidden size={24} fill="currentColor" />
            {isPlaying ? copy.pause : status === 'error' ? copy.retry : copy.play}
          </button>
          <a href={film.watch}>{copy.watch} {film.title} · {film.duration}s <span aria-hidden>↗</span></a>
        </div>
        <div className="mv-reel">
          {films.map((item, index) => (
            <button type="button" key={item.id} aria-pressed={index === selectedIndex} title={item.title}
              onClick={() => player.selectAndPlay(index)}>
              <Image src={item.icon} width={18} height={18} loading="lazy" fetchPriority="low" alt="" aria-hidden="true" />{item.family}
              {index === selectedIndex && <span className="mv-progress" style={{ transform: `scaleX(${player.progress ? player.progress / 100 : 1})` }} />}
            </button>
          ))}
        </div>
        <Link className="mv-more" href="/models" prefetch={false}>{copy.all} <span aria-hidden>↗</span></Link>
        <div className="mv-estimate">{quotes[selectedIndex]}</div>
      </div>
    </>
  );
}
