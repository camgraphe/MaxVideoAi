'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowUpRight, ExternalLink } from 'lucide-react';
import { formatDate, platformNames, rankPosts, type GalleryPost } from '../_lib/gallery';
import type { CreatorGalleryPost } from '@/lib/creator-rewards-contract';
import styles from '../creators.module.css';

const number = new Intl.NumberFormat('fr-FR');

export function CreatorGallery() {
  const [platform, setPlatform] = useState('');
  const [selectedAuthor, setSelectedAuthor] = useState('');
  const [sort, setSort] = useState('views');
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
  const ranked = rankPosts(approved).map((post, index) => ({ ...post, rank: index + 1 }));
  const shown = ranked.filter(
    (post) =>
      (!platform || post.platform === platform) && (!selectedAuthor || post.handle === selectedAuthor),
  );
  if (sort === 'date') shown.sort((a, b) => b.reviewedAt.localeCompare(a.reviewedAt));
  return (
    <>
      <header className={styles.intro}>
        <div>
          <h1>
            Les posts <em>les plus vus.</em>
          </h1>
          <p>Tutoriels, montages et avis sur MaxVideoAI. Ouvre un post pour le voir sur son réseau.</p>
        </div>
        <aside>
          <strong>Tu parles de MaxVideoAI ?</strong>
          <p>Relie ton post et découvre le programme de crédits.</p>
          <Link href="?vue=credits">Mon espace créateur ↗</Link>
        </aside>
      </header>
      <div className={styles.toolbar}>
        <div className={styles.filters} aria-label="Filtrer par réseau">
          {[['', 'Tous les réseaux'], ...Object.entries(platformNames)].map(([key, label]) => (
            <button type="button" key={key} aria-pressed={key === platform} onClick={() => setPlatform(key)}>
              {label}
            </button>
          ))}
        </div>
        <select aria-label="Trier les posts" value={sort} onChange={(event) => setSort(event.target.value)}>
          <option value="views">Les plus vus</option>
          <option value="date">Relevés récents</option>
        </select>
      </div>
      {selectedAuthor && (
        <p className={styles.notice}>
          Publications de {selectedAuthor} ·{' '}
          <button type="button" className={styles.inlineLink} onClick={() => setSelectedAuthor('')}>
            Tous les comptes
          </button>
        </p>
      )}
      <p className={styles.caption}>
        <b aria-live="polite">{shown.length} posts</b> · Vues relevées à la date indiquée. La sélection
        initiale provient des comptes officiels MaxVideoAI.
      </p>
      {galleryUnavailable && (
        <p className={styles.notice} role="status">
          Les nouveaux dépôts sont momentanément indisponibles. La sélection éditoriale reste consultable.
        </p>
      )}
      <div className={styles.grid}>
        {shown.map((post, index) => (
          <article key={post.url}>
            <a
              className={styles.poster}
              href={post.url}
              target="_blank"
              rel={post.rewarded ? 'sponsored noopener noreferrer' : 'noopener noreferrer'}
              aria-label={`Voir « ${post.title} » sur ${platformNames[post.platform]}`}
            >
              {post.image ? (
                <Image
                  src={post.image}
                  fill
                  alt=""
                  sizes="(max-width: 700px) 48vw, (max-width: 1000px) 33vw, 25vw"
                  priority={index === 0}
                />
              ) : (
                <ExternalLink size={38} aria-hidden="true" />
              )}
              <span className={styles.rank}>#{String(post.rank).padStart(2, '0')}</span>
              <span className={styles.network}>{platformNames[post.platform]}</span>
              <span className={styles.views}>
                <strong>{number.format(post.views)}</strong> vues
              </span>
              <ArrowUpRight className={styles.arrow} size={26} aria-hidden="true" />
            </a>
            <h2 className={styles.cardTitle}>
              <a
                href={post.url}
                target="_blank"
                rel={post.rewarded ? 'sponsored noopener noreferrer' : 'noopener noreferrer'}
              >
                {post.title}
              </a>
            </h2>
            <p className={styles.caption}>
              <button
                type="button"
                title="Filtrer les publications de ce compte"
                onClick={() => setSelectedAuthor(post.handle)}
              >
                {post.handle}
              </button>{' '}
              · <time dateTime={post.reviewedAt}>{formatDate(post.reviewedAt)}</time>
            </p>
          </article>
        ))}
      </div>
    </>
  );
}
