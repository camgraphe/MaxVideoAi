'use client';

import Image from 'next/image';
import { useRef, useState, type MouseEvent } from 'react';
import {
  ArrowDown,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Film,
  ListVideo,
  Play,
  RotateCw,
  X,
} from 'lucide-react';
import { useCreatorControlsReady } from '../_lib/use-creator-controls-ready';
import { creatorFilmFor } from '../_lib/creator-films';
import { platformNames, type GalleryPost } from '../_lib/gallery';
import styles from './gallery.module.css';

export function filmFor(post: GalleryPost) {
  return post.editorialId ? creatorFilmFor(post.editorialId) : undefined;
}

export function filmLength(seconds: number) {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export function sourceRel(post: GalleryPost) {
  return post.rewarded ? 'sponsored noopener noreferrer' : 'noopener noreferrer';
}

type ScreeningProps = {
  posts: GalleryPost[];
  onPlay: (post: GalleryPost) => void;
  initialFilmId?: string;
};

export function CreatorScreening({ posts, onPlay, initialFilmId }: ScreeningProps) {
  const controlsReady = useCreatorControlsReady();
  const [picked, setPicked] = useState(initialFilmId ?? '');
  const current = posts.find((post) => post.editorialId === picked) ?? posts[0];
  if (!current) return null;
  const index = posts.indexOf(current);
  const film = filmFor(current);
  const poster = film?.poster ?? current.image;
  const platform = platformNames[current.platform];
  const select = (post: GalleryPost) => setPicked(post.editorialId ?? '');

  return (
    <div className={styles.theatre} id="projection">
      <div className={styles.feature}>
        {poster && (
          <div className={styles.featureImage} key={poster}>
            <Image
              className={styles.ambient}
              src={poster}
              alt=""
              aria-hidden="true"
              fill
              sizes="(max-width: 700px) 100vw, 55vw"
              priority
            />
            <span className={styles.featureStill}>
              <Image
                src={poster}
                alt=""
                aria-hidden="true"
                fill
                sizes="(max-width: 700px) 62vw, 330px"
                priority
              />
            </span>
          </div>
        )}
        <div className={styles.featureCopy} key={current.url}>
          <div className={styles.featureLabel}>
            <Film size={14} aria-hidden="true" /> À l’affiche
          </div>
          <div className={styles.featureText}>
            <p className={styles.featureAuthor}>
              {platform}
              <span aria-hidden="true"> / </span>
              {current.handle}
            </p>
            <h2>{current.title}</h2>
          </div>
          <div className={styles.featureActions}>
            {film ? (
              <button
                type="button"
                disabled={!controlsReady}
                className={styles.play}
                onClick={() => onPlay(current)}
              >
                <Play size={16} fill="currentColor" aria-hidden="true" /> Lire le film
                <span>{filmLength(film.duration)}</span>
              </button>
            ) : (
              <a className={styles.play} href={current.url} target="_blank" rel={sourceRel(current)}>
                Voir sur {platform}
                <ArrowUpRight size={17} aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
        {posts.length > 1 && (
          <div className={styles.stepper}>
            <button
              type="button"
              disabled={!controlsReady}
              aria-label="Film précédent à l’affiche"
              onClick={() => select(posts[(index + posts.length - 1) % posts.length])}
            >
              <ChevronLeft size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={!controlsReady}
              aria-label="Film suivant à l’affiche"
              onClick={() => select(posts[(index + 1) % posts.length])}
            >
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      <section className={styles.lineup} aria-label="Sélection de films">
        <div className={styles.lineupHead}>
          <h3>
            <ListVideo size={18} aria-hidden="true" /> La sélection
          </h3>
          <span>{posts.length} films</span>
        </div>
        <div className={styles.lineupItems}>
          {posts.map((post) => {
            const media = filmFor(post);
            const image = media?.poster ?? post.image;
            return (
              <button
                className={styles.cue}
                type="button"
                disabled={!controlsReady}
                key={post.url}
                aria-pressed={post === current}
                aria-label={`Mettre « ${post.title} » à l’affiche`}
                onClick={() => select(post)}
              >
                <span className={styles.cueImage}>
                  {image && <Image src={image} alt="" aria-hidden="true" fill sizes="60px" />}
                </span>
                <span className={styles.cueText}>
                  <strong>{post.title}</strong>
                  <small>
                    {platformNames[post.platform]}
                    {media && <> · {filmLength(media.duration)}</>}
                  </small>
                </span>
                <span className={styles.cueMark} aria-hidden="true">
                  <Play size={12} fill="currentColor" />
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function GalleryHeading() {
  return (
    <header className={styles.heading}>
      <h1>La galerie</h1>
      <a href="#catalogue-createurs">
        Explorer les publications <ArrowDown size={15} aria-hidden="true" />
      </a>
    </header>
  );
}

export function CreatorFilmPlayer({ post, close }: { post: GalleryPost; close: () => void }) {
  const dialog = useRef<HTMLDialogElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const film = filmFor(post);
  if (!film) return null;
  function show(node: HTMLDialogElement | null) {
    dialog.current = node;
    if (node && !node.open) node.showModal();
  }
  function dismiss(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) dialog.current?.close();
  }
  return (
    <dialog
      ref={show}
      className={styles.dialog}
      aria-labelledby="gallery-player-title"
      onClose={close}
      onClick={dismiss}
    >
      <div className={styles.player}>
        <div className={styles.playerHead}>
          <div>
            <small>
              {platformNames[post.platform]} · {post.handle}
            </small>
            <h2 id="gallery-player-title">{post.title}</h2>
          </div>
          <button
            type="button"
            className={styles.close}
            aria-label="Fermer le lecteur"
            onClick={() => dialog.current?.close()}
          >
            <X size={21} aria-hidden="true" />
          </button>
        </div>
        {failed ? (
          <div className={styles.failed} role="status">
            <p>Le film n’a pas pu être chargé.</p>
            <button
              type="button"
              onClick={() => {
                setFailed(false);
                setAttempt((value) => value + 1);
              }}
            >
              <RotateCw aria-hidden="true" size={15} />
              Réessayer
            </button>
          </div>
        ) : (
          <video
            key={attempt}
            controls
            playsInline
            autoPlay
            preload="metadata"
            aria-label={post.title}
            width={film.width}
            height={film.height}
            src={film.src}
            poster={film.poster}
            onError={() => setFailed(true)}
          />
        )}
        <a className={styles.playerSource} href={post.url} target="_blank" rel={sourceRel(post)}>
          Publication originale sur {platformNames[post.platform]}{' '}
          <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </div>
    </dialog>
  );
}
