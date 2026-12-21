import Image from 'next/image';
import WatchLink from 'next/link';
import { isStablePublicMediaUrl } from '@/lib/media';
import { isHappyWanGalleryReviewPoster } from '@/lib/happywan-gallery-review-paths';
import type { CompareGalleryVideo } from '../_lib/compare-gallery-data';
import { ArrowRight, ArrowUpRight, Play } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { EngineIcon } from '@/components/ui/EngineIcon';
import type { EngineCatalogEntry } from '../_lib/compare-page-types';
import { formatEngineName } from '../_lib/compare-page-helpers';

export function CompareGenerateCard({ video, watchLabel, canGenerate, entry, fullProfileLabel, generateButtonLabel, generateWithLabel, side }: {
  video?: CompareGalleryVideo; watchLabel: string;
  canGenerate: boolean; entry: EngineCatalogEntry; fullProfileLabel: string;
  generateButtonLabel: string; generateWithLabel: string; side: 'left' | 'right';
}) {
  return <article className="compare-create-card" data-side={side}>
    {video && <WatchLink href={video.href} prefetch={false} className="compare-create-film"
      aria-label={[watchLabel, video.engineLabel || formatEngineName(entry), video.duration > 0 && `${video.duration} s`].filter(Boolean).join(' · ')}>
      <Image src={video.poster} alt="" aria-hidden="true" fill sizes="(max-width: 950px) 45vw, 25vw" loading="lazy"
        unoptimized={isHappyWanGalleryReviewPoster(video.poster) || !isStablePublicMediaUrl(video.poster)} />
      <span><Play size={14} fill="currentColor" aria-hidden />{video.duration > 0 && `${video.duration} s`}</span>
      {video.engineLabel && video.engineLabel !== formatEngineName(entry) && <small>{video.engineLabel}</small>}
    </WatchLink>}
    <div className="compare-create-identity">
      <EngineIcon engine={{ id: entry.engineId, label: formatEngineName(entry), brandId: entry.brandId }} size={36} framed={false} />
      <div><p className="sr-only">{canGenerate ? generateWithLabel : fullProfileLabel}</p><h3>{formatEngineName(entry)}</h3></div>
    </div>
    {canGenerate ? <Link href={`/app?engine=${entry.modelSlug}`} className="compare-create-button" data-analytics-event="cta_click" data-analytics-cta-name={entry.modelSlug} data-analytics-cta-location="comparison_scorecard" data-analytics-target-family="workspace">
      {generateButtonLabel}<ArrowRight size={19} aria-hidden="true" />
    </Link> : null}
    <Link href={{ pathname: '/models/[slug]', params: { slug: entry.modelSlug } }} className="compare-create-profile">
      {fullProfileLabel}<ArrowUpRight size={16} aria-hidden="true" />
    </Link>
  </article>;
}
