'use client';

import Image from 'next/image';
import { Play } from 'lucide-react';
import { useContext, useState } from 'react';
import { isStablePublicMediaUrl } from '@/lib/media';
import { isHappyWanGalleryReviewPoster } from '@/lib/happywan-gallery-review-paths';
import { CompareGalleryReaderContext } from './CompareGalleryReader.client';
import type { CompareGalleryVideo } from '../_lib/compare-gallery-data';

type Cover = Pick<CompareGalleryVideo, 'id' | 'href' | 'poster' | 'duration' | 'engineLabel'>;

export function CompareDuelCover({ side, items, name, watchLabel }: {
  side: 'left' | 'right'; items: Cover[]; name: string; watchLabel: string;
}) {
  const reader = useContext(CompareGalleryReaderContext);
  const [failed, setFailed] = useState<string>();
  const item = items.find(clip => clip.id === reader?.featured[side]) ?? items[0];
  if (!item) return null;
  const duration = item.duration > 0 ? `${item.duration} s` : '';
  return (
    <button type="button" className={`compare-duel-cover compare-duel-cover--${side}`}
      data-swapped={reader?.featured[side] ? true : undefined} aria-haspopup="dialog" aria-label={[watchLabel, item.engineLabel || name, duration].filter(Boolean).join(' · ')}
      onClick={() => reader?.open(item)}>
      {failed !== item.poster && (
        <Image key={item.poster} src={item.poster} alt="" fill sizes="(max-width: 700px) 76vw, (max-width: 1280px) 56vw, 700px"
          loading="eager" priority={side === 'left' && !reader?.featured[side]}
          unoptimized={isHappyWanGalleryReviewPoster(item.poster) || !isStablePublicMediaUrl(item.poster)} onError={() => setFailed(item.poster)} />
      )}
      <span className="compare-duel-play"><Play size={16} fill="currentColor" aria-hidden />{duration}</span>
    </button>
  );
}
