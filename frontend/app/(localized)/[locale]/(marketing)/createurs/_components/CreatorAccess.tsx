import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Layers3 } from 'lucide-react';
import { buildLoginHref } from '@/lib/auth-entry-href';
import { editorialPosts } from '../_lib/gallery';
import ui from './espace.module.css';

const covers = ['officiel-rs-dandys-001', 'officiel-pr-067', 'officiel-pr-006']
  .map((id) => editorialPosts.find((post) => post.id === id))
  .flatMap((post) => (post?.image ? [post.image] : []));

export function CreatorAccess({ submit }: { submit: boolean }) {
  const nextPath = `/fr/createurs?vue=${submit ? 'relier' : 'credits'}`;
  return (
    <section className={ui.access}>
      <div className={ui.accessIntro}>
        <h1>{submit ? 'Relie ta publication.' : 'Ton espace créateur.'}</h1>
        <p>
          {submit
            ? 'Connecte-toi, puis colle le lien de ton post. Tu pourras suivre sa vérification ici.'
            : 'Connecte-toi pour retrouver tes publications, ton lien personnel et ton solde de crédits.'}
        </p>
        <div className={ui.actions}>
          <Link className={ui.amberButton} href={buildLoginHref({ mode: 'signin', nextPath, locale: 'fr' })}>
            Se connecter <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link className={ui.onDarkLink} href={buildLoginHref({ mode: 'signup', nextPath, locale: 'fr' })}>
            Créer un compte
          </Link>
        </div>
      </div>
      <Link href="?vue=galerie" className={ui.accessGallery}>
        <span className={ui.posters} aria-hidden="true">
          {covers.map((src, index) => (
            <span key={src}>
              <Image
                src={src}
                priority={index === 0}
                width={280}
                height={498}
                sizes="(max-width: 700px) 25vw, 170px"
                alt=""
                aria-hidden="true"
              />
            </span>
          ))}
        </span>
        <span className={ui.galleryLink}>
          <Layers3 size={16} aria-hidden="true" /> Explorer la galerie{' '}
          <ArrowUpRight size={15} aria-hidden="true" />
        </span>
      </Link>
    </section>
  );
}
