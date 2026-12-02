"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import {
  ArrowDownWideNarrow,
  ArrowUpRight,
  ChevronDown,
  Eye,
  UserRound,
  X,
} from "lucide-react";
import type { CreatorGalleryPost } from "@/lib/creator-rewards-contract";
import {
  formatDate,
  platformNames,
  rankPosts,
  type GalleryPost,
} from "../_lib/gallery";
import styles from "./gallery.module.css";

const number = new Intl.NumberFormat("fr-FR");
const networks = [["", "Tous les réseaux"], ...Object.entries(platformNames)];

function GalleryCard({
  post,
  layout,
  onAuthor,
}: {
  post: GalleryPost;
  layout: "lead" | "side" | "tile";
  onAuthor: (author: string) => void;
}) {
  const platform = platformNames[post.platform];
  return (
    <article className={`${styles.card} ${styles[layout]}`}>
      {post.image && (
        <div className={styles.media}>
          <Image
            src={post.image}
            fill
            alt=""
            aria-hidden="true"
            sizes={
              layout === "lead"
                ? "(max-width: 700px) 40vw, 22vw"
                : layout === "side"
                  ? "115px"
                  : "(max-width: 700px) 44vw, (max-width: 1020px) 30vw, 20vw"
            }
            priority={layout === "lead"}
          />
        </div>
      )}
      <div className={styles.copy}>
        <p className={styles.platform}>{platform}</p>
        <h2 className={styles.title}>
          <a
            href={post.url}
            target="_blank"
            rel={
              post.rewarded
                ? "sponsored noopener noreferrer"
                : "noopener noreferrer"
            }
            aria-label={`Voir « ${post.title} » sur ${platform}`}
          >
            {post.title}
            <ArrowUpRight aria-hidden="true" size={17} />
          </a>
        </h2>
        <button
          type="button"
          className={styles.byline}
          onClick={() => onAuthor(post.handle)}
          aria-label={`Filtrer les publications du compte ${post.handle}`}
        >
          {post.handle}
        </button>
        <div className={styles.observation}>
          <span className={styles.views}>
            <Eye size={16} aria-hidden="true" />
            {post.views === null ? "Vues indisponibles" : number.format(post.views) + " vues"}
          </span>
          <time dateTime={post.reviewedAt}>
            Relevé le {formatDate(post.reviewedAt)}
          </time>
        </div>
      </div>
    </article>
  );
}

export function CreatorGallery() {
  const [platform, setPlatform] = useState("");
  const [selectedAuthor, setSelectedAuthor] = useState("");
  const [sort, setSort] = useState("views");
  const [approved, setApproved] = useState<GalleryPost[]>([]);
  const [galleryUnavailable, setGalleryUnavailable] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function readGallery() {
      try {
        const response = await fetch("/api/creator-rewards/gallery", {
          signal: controller.signal,
          cache: "no-store",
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
  const ranked = rankPosts(approved);
  const authors = [...new Set(ranked.map((post) => post.handle))].sort((a, b) =>
    a.localeCompare(b, "fr"),
  );
  const shown = ranked.filter(
    (post) =>
      (!platform || post.platform === platform) &&
      (!selectedAuthor || post.handle === selectedAuthor),
  );
  if (sort === "date")
    shown.sort((a, b) => b.reviewedAt.localeCompare(a.reviewedAt));
  const opening = shown.slice(0, 3);
  const rest = shown.slice(3);
  return (
    <section className={styles.gallery} aria-labelledby="gallery-title">
      <header className={styles.header}>
        <h1 id="gallery-title">La galerie des créateurs</h1>
        <p>
          Films, essais et tutoriels autour de MaxVideoAI. Chaque publication
          s’ouvre sur le compte de son auteur.
        </p>
      </header>
      <div className={styles.toolbar}>
        <div
          className={styles.filters}
          role="group"
          aria-label="Filtrer par réseau"
        >
          {networks.map(([key, label]) => (
            <button
              type="button"
              key={key}
              aria-pressed={key === platform}
              aria-label={label}
              onClick={() => setPlatform(key)}
            >
              {key ? (
                label
              ) : (
                <>
                  Tous<span className={styles.allNetworks}> les réseaux</span>
                </>
              )}
            </button>
          ))}
        </div>
        <div className={styles.selects}>
          <label>
            <UserRound size={15} aria-hidden="true" />
            <select
              aria-label="Filtrer par compte"
              value={selectedAuthor}
              onChange={(event) => setSelectedAuthor(event.target.value)}
            >
              <option value="">Tous les comptes</option>
              {authors.map((author) => (
                <option key={author} value={author}>
                  {author}
                </option>
              ))}
            </select>
            <ChevronDown size={14} aria-hidden="true" />
          </label>
          <label>
            <ArrowDownWideNarrow size={16} aria-hidden="true" />
            <select
              aria-label="Trier les posts"
              value={sort}
              onChange={(event) => setSort(event.target.value)}
            >
              <option value="views">Les plus vus</option>
              <option value="date">Relevés récents</option>
            </select>
            <ChevronDown size={14} aria-hidden="true" />
          </label>
        </div>
      </div>
      <div className={styles.results}>
        <span role="status">
          {shown.length} publication{shown.length === 1 ? "" : "s"}
        </span>
        {selectedAuthor && (
          <button
            type="button"
            aria-label="Tous les comptes"
            title="Afficher tous les comptes"
            onClick={() => setSelectedAuthor("")}
          >
            {selectedAuthor}
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </div>
      {galleryUnavailable && (
        <p className={styles.notice} role="status">
          Les nouvelles publications sont momentanément indisponibles. La
          sélection des comptes officiels reste consultable.
        </p>
      )}
      {shown.length === 0 ? (
        <div className={styles.empty}>
          <p>Aucune publication pour cette sélection.</p>
          <button
            type="button"
            onClick={() => {
              setSelectedAuthor("");
              setPlatform("");
            }}
          >
            Réinitialiser les filtres
          </button>
        </div>
      ) : (
        <>
          <div className={styles.opening}>
            {opening.map((post, i) => (
              <GalleryCard
                key={post.url}
                post={post}
                layout={i === 0 ? "lead" : "side"}
                onAuthor={setSelectedAuthor}
              />
            ))}
          </div>
          {rest.length > 0 && (
            <div className={styles.grid}>
              {rest.map((post) => (
                <GalleryCard
                  key={post.url}
                  post={post}
                  layout="tile"
                  onAuthor={setSelectedAuthor}
                />
              ))}
            </div>
          )}
        </>
      )}
      <p className={styles.source}>
        La sélection initiale provient des comptes officiels de MaxVideoAI. Les
        relevés de vues sont datés et propres à chaque réseau.
      </p>
    </section>
  );
}
