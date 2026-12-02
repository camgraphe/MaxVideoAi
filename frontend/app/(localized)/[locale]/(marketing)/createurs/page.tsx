import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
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
  const program = requested === 'programme' || requested === 'guide' || requested === 'pilotage';
  const submit = requested === 'relier' || requested === 'diffuser';
  const view = program ? 'programme' : submit ? 'relier' : requested === 'credits' ? 'credits' : 'explorer';

  return (
    <div className={styles.root}>
      <nav className={styles.sectionNav} aria-label="Rubrique créateurs">
        <strong>Créateurs</strong>
        <Link href="/fr/createurs" aria-current={view === 'explorer' ? 'page' : undefined}>
          Les plus vus
        </Link>
        <Link href="?vue=programme" aria-current={program ? 'page' : undefined}>
          Le programme
        </Link>
        <Link href="?vue=credits" aria-current={view === 'credits' ? 'page' : undefined}>
          Mon espace
        </Link>
        <Link href="?vue=relier" className={styles.cta} aria-current={submit ? 'page' : undefined}>
          ＋ Relier un post
        </Link>
      </nav>
      <div className={styles.content}>
        {view === 'explorer' ? (
          <CreatorGallery />
        ) : program ? (
          <CreatorProgram />
        ) : (
          <CreatorSpace submit={submit} />
        )}
      </div>
    </div>
  );
}
