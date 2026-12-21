'use client';

import Image from 'next/image';
import { useState } from 'react';
import { ArrowUpRight, BadgeDollarSign, Box, Clapperboard, Film, GalleryHorizontal, ImageIcon, Megaphone,
  Smartphone, Sparkles, Type, Volume2, VolumeX, WandSparkles } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { ComparisonPreview } from './_components/ComparisonPreview';
import { HubRail, type RailLabels } from './_components/HubRail.client';
import type { HubPair } from '@/lib/compare-hub/data';

const icons: Record<string, typeof Film> = {
  cinematic: Clapperboard, ads: Megaphone, social: Smartphone, product: Box, storyboards: GalleryHorizontal,
  audio: Volume2, 'no-audio': VolumeX, 'best-value': BadgeDollarSign, 'best-quality': Sparkles,
  'text-to-video': Type, 'image-to-video': ImageIcon, 'video-to-video': WandSparkles,
};

type UseCaseBucketView = {
  id: string;
  label: string;
  pairs: HubPair[];
  scene?: { poster: string; question: string };
  images?: Record<string, string | undefined>[];
};

type UseCaseExplorerProps = {
  buckets: UseCaseBucketView[];
  controls: RailLabels;
};

export function UseCaseExplorer({ buckets, controls }: UseCaseExplorerProps) {
  const [activeId, setActiveId] = useState(buckets[0]?.id ?? '');
  const active = buckets.find(bucket => bucket.id === activeId) ?? buckets[0];
  if (!active) return null;
  const tabs = buckets.map(bucket => {
    const Icon = icons[bucket.id] ?? Film;
    const selected = bucket === active;
    return (
      <button key={bucket.id} type="button" aria-pressed={selected}
        onClick={event => {
          setActiveId(bucket.id);
          event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }}
        className="hub-mode">
        <Icon aria-hidden size={17} strokeWidth={1.7} />{bucket.label}
      </button>
    );
  });

  return (
    <div className="hub-explorer">
      <HubRail labels={controls}>{tabs}</HubRail>
      <div className={active.scene ? 'hub-use-stage' : ''}>
        {active.scene && (
          <div className="hub-scene">
            <span className="hub-still">
              <Image key={active.id} src={active.scene.poster} alt="" aria-hidden="true" fill sizes="(max-width: 760px) 90vw, 560px"
                loading="lazy" fetchPriority="low" quality={52} />
            </span>
            <strong>{active.scene.question}</strong>
          </div>
        )}
        <div className="hub-use-results" aria-live="polite">
          {active.pairs.map((pair, i) => (
            <Link key={pair.slug}
              href={{ pathname: '/ai-video-engines/[slug]', params: { slug: pair.slug } }}
              prefetch={false}
              className="hub-use-pair">
              {active.images?.[i] && <ComparisonPreview pair={pair} covers={active.images[i]} compact />}
              <span>{pair.label}</span>
              <ArrowUpRight aria-hidden size={20} />
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
