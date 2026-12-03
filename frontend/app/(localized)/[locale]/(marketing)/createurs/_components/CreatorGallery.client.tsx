'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import {
  ArrowDownWideNarrow,
  ArrowUpRight,
  ChevronDown,
  Eye,
  Film,
  Info,
  Play,
  Search,
  UserRound,
  X,
} from 'lucide-react';
import type { CreatorGalleryPost } from '@/lib/creator-rewards-contract';
import { useCreatorControlsReady } from '../_lib/use-creator-controls-ready';
import { formatDate, platformNames, rankPosts, recentFirst, type GalleryPost } from '../_lib/gallery';
import {
  CreatorFilmPlayer,
  CreatorScreening,
  GalleryHeading,
  filmFor,
  filmLength,
  sourceRel,
} from './CreatorScreening.client';
import styles from './gallery.module.css';

const number = new Intl.NumberFormat('fr-FR');
const pageSize = 12;
const selection = [
  'officiel-pr-088',
  'officiel-rs-mamie-parkour-001',
  'officiel-pr-067',
  'officiel-rs-mamies-001',
  'officiel-pr-102',
];
const networks = [['', 'Tous les réseaux'], ...Object.entries(platformNames)];
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('fr-FR');

function GalleryCard({
  post,
  controlsReady,
  onPlay,
  onAuthor,
}: {
  post: GalleryPost;
  controlsReady: boolean;
  onPlay: (post: GalleryPost) => void;
  onAuthor: (author: string) => void;
}) {
  const film = filmFor(post);
  const platform = platformNames[post.platform];
  const poster = film?.poster ?? post.image;
  const image = (
    <>
      {poster ? (
        <Image
          src={poster}
          alt=""
          aria-hidden="true"
          fill
          sizes="(max-width: 600px) 44vw, (max-width: 1000px) 29vw, 21vw"
        />
      ) : (
        <span className={styles.noPoster}>
          <Film size={34} aria-hidden="true" />
          <span>{post.handle}</span>
        </span>
      )}
      <span className={styles.posterAction} aria-hidden="true">
        {film ? <Play size={16} fill="currentColor" /> : <ArrowUpRight size={19} />}
      </span>
      {film && <span className={styles.runtime}>{filmLength(film.duration)}</span>}
    </>
  );
  const sourceLabel = `Voir « ${post.title} » sur ${platform}`;
  return (
    <article className={styles.card}>
      {film ? (
        <button
          type="button"
          disabled={!controlsReady}
          className={styles.poster}
          aria-label={`Lire « ${post.title} »`}
          onClick={() => onPlay(post)}
        >
          {image}
        </button>
      ) : (
        <a
          className={styles.poster}
          aria-label={sourceLabel}
          href={post.url}
          target="_blank"
          rel={sourceRel(post)}
        >
          {image}
        </a>
      )}
      <div className={styles.cardMeta}>
        <span>{platform}</span>
        <span className={styles.metaDot} aria-hidden="true">
          ·
        </span>
        <button
          type="button"
          disabled={!controlsReady}
          className={styles.author}
          aria-label={`Filtrer les publications du compte ${post.handle}`}
          onClick={() => onAuthor(post.handle)}
        >
          {post.handle}
        </button>
      </div>
      <h3>
        {film ? (
          <a href={post.url} target="_blank" rel={sourceRel(post)} aria-label={sourceLabel}>
            {post.title}
            <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        ) : (
          post.title
        )}
      </h3>
      <p className={styles.views}>
        <Eye size={14} aria-hidden="true" />
        {post.views === null ? 'Vues indisponibles' : number.format(post.views) + ' vues'}
        <time dateTime={post.reviewedAt} title={`Relevé le ${formatDate(post.reviewedAt)}`}>
          {' '}
          · {formatDate(post.reviewedAt)}
        </time>
      </p>
    </article>
  );
}

export function CreatorGallery({ initialFilmId }: { initialFilmId?: string }) {
  const controlsReady = useCreatorControlsReady();
  const [platform, setPlatform] = useState('');
  const [author, setAuthor] = useState('');
  const [sort, setSort] = useState('views');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(pageSize);
  const [player, setPlayer] = useState<GalleryPost | null>(null);
  const [approved, setApproved] = useState<GalleryPost[]>([]);
  const [galleryUnavailable, setGalleryUnavailable] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function readGallery() {
      try {
        const response = await fetch('/api/creator-rewards/gallery', {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!response.ok) throw new Error();
        const result: { posts: CreatorGalleryPost[] } = await response.json();
        if (!controller.signal.aborted) {
          setApproved(
            result.posts.map((post) => ({
              id: post.canonicalUrl,
              url: post.canonicalUrl,
              platform: post.platform,
              title: `Publication de ${post.author}`,
              views: post.verifiedViews,
              reviewedAt: post.observedAt,
              handle: post.author,
              rewarded: post.rewarded,
            })),
          );
        }
      } catch {
        if (!controller.signal.aborted) setGalleryUnavailable(true);
      }
    }
    void readGallery();
    return () => controller.abort();
  }, []);
  const ranked = useMemo(() => rankPosts(approved), [approved]);
  const featured = selection.flatMap((id) =>
    ranked.filter((post) => post.editorialId === id && filmFor(post)),
  );
  const authors = [...new Set(ranked.map((post) => post.handle))].sort((a, b) => a.localeCompare(b, 'fr'));
  const term = normalize(query.trim());
  const shown = ranked.filter(
    (post) =>
      (!platform || post.platform === platform) &&
      (!author || post.handle === author) &&
      (!term || normalize(`${post.title} ${post.handle} ${platformNames[post.platform]}`).includes(term)),
  );
  if (sort === 'date') shown.sort(recentFirst);
  function selectAuthor(handle: string) {
    setAuthor(handle);
    setLimit(pageSize);
  }
  function clearFilters() {
    setPlatform('');
    setQuery('');
    selectAuthor('');
  }
  return (
    <section className={styles.gallery} aria-label="Galerie des créateurs">
      <GalleryHeading />
      <CreatorScreening
        key={initialFilmId ?? ''}
        posts={featured}
        initialFilmId={initialFilmId}
        onPlay={setPlayer}
      />
      <section className={styles.catalog} id="catalogue-createurs" aria-labelledby="gallery-catalog-title">
        <div className={styles.catalogHead}>
          <div>
            <h2 id="gallery-catalog-title">Les publications</h2>
            <span className={styles.count} role="status" aria-label={`${shown.length} publications`}>
              {shown.length}
            </span>
          </div>
          <label className={styles.search}>
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              disabled={!controlsReady}
              aria-label="Rechercher une publication"
              placeholder="Rechercher une publication"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setLimit(pageSize);
              }}
            />
          </label>
        </div>
        <div className={styles.toolbar}>
          <div className={styles.filters} role="group" aria-label="Filtrer par réseau">
            {networks.map(([key, label]) => (
              <button
                type="button"
                disabled={!controlsReady}
                key={key}
                aria-pressed={key === platform}
                aria-label={label}
                onClick={() => {
                  setPlatform(key);
                  setLimit(pageSize);
                }}
              >
                {key ? label : 'Tous'}
              </button>
            ))}
          </div>
          <div className={styles.selects}>
            <label>
              <UserRound size={14} aria-hidden="true" />
              <select
                disabled={!controlsReady}
                aria-label="Filtrer par compte"
                value={author}
                onChange={(event) => selectAuthor(event.target.value)}
              >
                <option value="">Tous les comptes</option>
                {authors.map((handle) => (
                  <option key={handle}>{handle}</option>
                ))}
              </select>
              <ChevronDown size={13} aria-hidden="true" />
            </label>
            <label>
              <ArrowDownWideNarrow size={14} aria-hidden="true" />
              <select
                disabled={!controlsReady}
                aria-label="Trier les posts"
                value={sort}
                onChange={(event) => {
                  setSort(event.target.value);
                  setLimit(pageSize);
                }}
              >
                <option value="views">Les plus vus</option>
                <option value="date">Relevés récents</option>
              </select>
              <ChevronDown size={13} aria-hidden="true" />
            </label>
          </div>
        </div>
        {author && (
          <button
            className={styles.authorChip}
            type="button"
            disabled={!controlsReady}
            aria-label="Tous les comptes"
            title="Afficher tous les comptes"
            onClick={() => selectAuthor('')}
          >
            {author} <X size={14} aria-hidden="true" />
          </button>
        )}
        {galleryUnavailable && (
          <p className={styles.notice} role="status">
            Les publications récemment approuvées sont momentanément indisponibles.
          </p>
        )}
        {shown.length ? (
          <div className={styles.grid}>
            {shown.slice(0, limit).map((post) => (
              <GalleryCard
                key={post.url}
                controlsReady={controlsReady}
                post={post}
                onPlay={setPlayer}
                onAuthor={selectAuthor}
              />
            ))}
          </div>
        ) : (
          <div className={styles.empty}>
            <Search size={25} aria-hidden="true" />
            <h3>Aucune publication trouvée</h3>
            <button type="button" disabled={!controlsReady} onClick={clearFilters}>
              Réinitialiser les filtres
            </button>
          </div>
        )}
        {shown.length > limit && (
          <div className={styles.more}>
            <button type="button" disabled={!controlsReady} onClick={() => setLimit(limit + pageSize)}>
              Afficher plus de publications <ChevronDown size={15} aria-hidden="true" />
            </button>
          </div>
        )}
        <details className={styles.about}>
          <summary>
            <Info size={14} aria-hidden="true" /> À propos des vues{' '}
            <ChevronDown size={13} aria-hidden="true" />
          </summary>
          <p>
            Chaque compteur indique les vues publiques relevées à la date affichée. Les premières publications
            proviennent des comptes officiels de MaxVideoAI.
          </p>
        </details>
      </section>
      {player && <CreatorFilmPlayer post={player} close={() => setPlayer(null)} />}
    </section>
  );
}
