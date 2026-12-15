'use client';

import { useEffect, type ReactNode } from 'react';
import Image from 'next/image';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { useHeroVideoPlayback } from '@/components/marketing/home/useHeroVideoPlayback';
import { HomeLcpPoster } from '@/components/marketing/home/HomeLcpPoster';
import type { heroCopy } from './locale';
import { useReelChapters } from './useReelChapters';
import type { Film } from './reel';

export function HeroPlayer({ films, quotes, copy }: {
  films: Film[]; quotes: ReactNode[]; copy: ReturnType<typeof heroCopy>;
}) {
  const player = useHeroVideoPlayback([films[0]], { mobileAutoplay: true });
  const { selected: opening, playbackAttempt, isPlaying, status } = player;
  const { selectedIndex, progress, selectAndPlay, mediaHandlers } = useReelChapters(films, player);
  const film = films[selectedIndex];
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
      <div id="home-cinema-film" className="mv-film" ref={player.playerRef} data-framing={opening.framing} data-hold={player.hasTransitionFrame || undefined}>
        <HomeLcpPoster alt={opening.alt} desktop={opening.poster} mobile={opening.mobile} />
        <canvas aria-hidden ref={player.transitionCanvasRef} hidden={!player.hasTransitionFrame} />
        {player.shouldLoadVideo && playbackAttempt && (
          <video ref={player.videoRef} key={playbackAttempt.id}
            aria-label={film.title} style={{ opacity: player.isFrameReady ? 1 : 0 }}
            playsInline muted={player.isMuted} preload={player.canAutoplay ? 'metadata' : 'auto'} {...mediaHandlers}>
            <source src={playbackAttempt.rendition.src} type="video/mp4" onError={player.onSourceError} />
          </video>
        )}
      </div>
      <div className="mv-shelf" id="model-brands">
        <div className="mv-film-actions">
          <button type="button" aria-controls="home-cinema-film" data-play-label={copy.play}
            onClick={player.handlePlayToggle} aria-busy={status === 'loading'}>
            <Icon aria-hidden size={24} fill="currentColor" />
            <span>{isPlaying ? copy.pause : status === 'error' ? copy.retry : copy.play}</span>
          </button>
          <a href={film.watch}>{copy.watch} {film.title} · {film.duration}s <span aria-hidden>↗</span></a>
        </div>
        <div className="mv-reel">
          {films.map((item, index) => (
            <button type="button" key={item.id} aria-controls="home-cinema-film" aria-pressed={index === selectedIndex} title={item.title}
              onClick={() => selectAndPlay(index)}>
              <Image src={item.icon} width={18} height={18} loading="lazy" fetchPriority="low" alt="" aria-hidden="true" />{item.family}
              {index === selectedIndex && <span className="mv-progress" style={{ transform: `scaleX(${progress})` }} />}
            </button>
          ))}
        </div>
        <Link className="mv-more" href="/models" prefetch={false}>{copy.all} <span aria-hidden>↗</span></Link>
        <div className="mv-estimate">{quotes[selectedIndex]}</div>
      </div>
    </>
  );
}
