'use client';

import { useRef, useState } from 'react';
import { ArrowUpRight, Play } from 'lucide-react';
import Image from 'next/image';
import type { HomeFilm } from '../_lib/media';

const clock = (seconds: number) => [Math.floor(seconds / 60), Math.floor(seconds % 60)]
  .map(value => value.toString().padStart(2, '0')).join(':');

export function HomeScreening({ films, heading, montage, note }: {
  films: HomeFilm[]; heading: string; montage: boolean; note: string;
}) {
  const player = useRef<HTMLVideoElement>(null);
  const [selected, setSelected] = useState(0);
  const [error,setError] = useState('');
  const attempt = useRef(0);
  const current = films[selected] ?? films[0];
  if (!current) return <p className="ar-empty">Aucune vidéo affichée pour cette sélection.</p>;
  const play = (index: number) => {
    const video = player.current;
    const film = films[index];
    const request = ++attempt.current;
    setError('');
    setSelected(index);
    if (!video || !film.videoSrc) return;
    if (video.getAttribute('src') !== film.videoSrc) {
      video.pause();
      video.src = film.videoSrc;
      video.poster = film.poster;
    } else if (video.error) video.load();
    video.currentTime = film.start ?? 0;
    void video.play().catch(() => {
      if (request === attempt.current && video.paused)
        setError('Lecture interrompue. Relance le lecteur ou ouvre la vidéo d’origine.');
    });
  };
  return <section className="ha-screen">
    <div>
      <div className="ar-line"><h2>{heading}</h2>
        <span className="ar-note">{montage ? clock(films[films.length - 1].end ?? 0)+' · ' : ''}{films.length} {montage ? 'chapitres' : 'vidéos'}</span>
      </div>
      <video aria-label={heading} ref={player} className="ha-video" controls preload="none" playsInline
        poster={current.poster} src={current.videoSrc ?? undefined}
        onPlaying={() => setError('')}
        onTimeUpdate={event => {
          if (!montage) return;
          const time = event.currentTarget.currentTime;
          const index = films.findIndex(f => time >= (f.start ?? 0) && time < (f.end ?? Infinity));
          if (index >= 0 && selected !== index) setSelected(index);
        }}
        onError={() => setError('Le lecteur ne peut pas ouvrir cette vidéo.')}/>
      {error && <p role="alert" className="ar-alert">{error}</p>}
      <div className="ar-line ha-caption">
        <h3>{current.title}</h3>
        {current.watch && <a className="ad-button" target="_blank" rel="noopener noreferrer" href={current.watch}>
          Voir l’original <ArrowUpRight size={14}/></a>}
        {current.sourceId && <a href={'/admin/video-seo?video='+encodeURIComponent(current.sourceId)}>SEO vidéo</a>}
      </div>
      <p className="ar-note">{[current.name,current.mode === 't2v' ? 'Texte vers vidéo' : current.mode === 'i2v' ? 'Image vers vidéo' : null,
        current.resolution, current.duration ? `Prise de ${current.duration} s` : null,
        current.audio == null ? null : current.audio ? 'Avec son' : 'Sans son'].filter(Boolean).join(' · ')}</p>
    </div>
    <div>
      <h2>{montage ? 'Aller au chapitre' : 'Choisir une vidéo'}</h2>
      <ol className="ha-films">
        {films.map((film, index) => <li key={film.id}>
          <button type="button" onClick={() => play(index)} aria-current={selected === index ? 'true' : undefined} disabled={!film.videoSrc}>
            {montage ? <time>{clock(film.start ?? 0)}</time>
              : film.poster ? <Image unoptimized width={64} height={36} src={film.poster} alt=""/> : null}
            <span><strong>{film.title}</strong><small>{film.name}</small></span>
            <Play size={14} fill={selected === index ? 'currentColor' : 'none'} aria-hidden/>
          </button>
        </li>)}
      </ol>
      <p className="ar-note">{note}</p>
    </div>
  </section>;
}
