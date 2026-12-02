import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CreatorNavigation } from './_components/CreatorNavigation';
import { isCreatorRewardsEnabled, isLocalCreatorPreview } from '@/config/creator-rewards';
import { CreatorGallery } from './_components/CreatorGallery.client';
import { CreatorProgram } from './_components/CreatorProgram';
import { CreatorPublishingPreview } from './_components/CreatorPublishingPreview.client';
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
  searchParams: Promise<{ vue?: string; film?: string; conditions?: string }>;
};

export default async function CreatorsPage({ params, searchParams }: PageProps) {
  if ((await params).locale !== 'fr' || !isCreatorRewardsEnabled()) notFound();
  const { vue: requested, film, conditions } = await searchParams;
  const publishing = requested === 'preparer';
  const localPreview = isLocalCreatorPreview();
  if (publishing && !localPreview) notFound();
  const gallery = requested === 'galerie' || requested === 'explorer';
  const submit = requested === 'relier' || requested === 'diffuser';
  const view = gallery ? 'galerie' : submit ? 'relier' : requested === 'credits' ? 'credits' : 'programme';

  return (
    <div className={styles.root}>
      <div className={styles.workbench}>
        <CreatorNavigation view={view} />
        <div className={styles.content} id="creator-content" tabIndex={-1}>
          {publishing ? (
            <CreatorPublishingPreview />
          ) : view === 'galerie' ? (
            <CreatorGallery initialFilmId={typeof film === 'string' ? film : undefined} />
          ) : view === 'programme' ? (
            <CreatorProgram showConditions={conditions === '1'} localPreview={localPreview} />
          ) : (
            <CreatorSpace submit={submit} />
          )}
        </div>
      </div>
    </div>
  );
}
