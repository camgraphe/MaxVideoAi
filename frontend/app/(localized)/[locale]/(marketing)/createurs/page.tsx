import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { Plus, UserRound } from 'lucide-react';
import { isCreatorRewardsEnabled } from '@/config/creator-rewards';
import { CreatorGallery } from './_components/CreatorGallery.client';
import { CreatorProgram } from './_components/CreatorProgram';
import { CreatorSpace } from './_components/CreatorSpace.client';
import styles from './creators.module.css';

export const metadata: Metadata = {
  title: 'Créateurs',
  description: 'Les tutoriels, montages et avis sur MaxVideoAI, et le programme de crédits pour créateurs.',
  alternates: { canonical: '/fr/createurs' },
  robots: { index: false, follow: false },
};

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ vue?: string }>;
};

export default async function CreatorsPage({ params, searchParams }: PageProps) {
  if ((await params).locale !== 'fr' || !isCreatorRewardsEnabled()) notFound();
  const requested = (await searchParams).vue;
  const gallery = requested === 'galerie' || requested === 'explorer';
  const submit = requested === 'relier' || requested === 'diffuser';
  const view = gallery ? 'galerie' : submit ? 'relier' : requested === 'credits' ? 'credits' : 'programme';

  return (
    <div className={styles.root}>
      <div className={styles.navBand}>
        <nav className={`container-page ${styles.sectionNav}`} aria-label="Rubrique créateurs">
          <div className={styles.tabs}>
            <Link href="/fr/createurs" aria-current={view === 'programme' ? 'page' : undefined}>
              Le programme
            </Link>
            <Link href="?vue=galerie" aria-current={gallery ? 'page' : undefined}>
              Galerie
            </Link>
          </div>
          <div className={styles.tools}>
            <Link href="?vue=credits" aria-current={view === 'credits' ? 'page' : undefined}>
              <UserRound size={15} aria-hidden="true" /> Mon espace
            </Link>
            <Link href="?vue=relier" aria-current={submit ? 'page' : undefined}>
              <Plus size={16} aria-hidden="true" /> Relier un post
            </Link>
          </div>
        </nav>
      </div>
      <div className={`container-page ${styles.content}`}>
        {view === 'galerie' ? (
          <CreatorGallery />
        ) : view === 'programme' ? (
          <CreatorProgram />
        ) : (
          <CreatorSpace submit={submit} />
        )}
      </div>
    </div>
  );
}
