'use client';

import { useContext, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Play } from 'lucide-react';
import { isStablePublicMediaUrl } from '@/lib/media';
import { isHappyWanGalleryReviewPoster } from '@/lib/happywan-gallery-review-paths';
import { useExampleCardPlayback } from '@/components/examples/useExampleCardPlayback';
import type { CompareGalleryVideo } from '../_lib/compare-gallery-data';
import { CompareGalleryReaderContext } from './CompareGalleryReader.client';

export function CompareGalleryCard({ item, name, watchLabel, side, first, selectLabel }: {
  item: CompareGalleryVideo; name: string; watchLabel: string; side?: 'left' | 'right'; first?: boolean; selectLabel?: string;
}) {
  const reader = useContext(CompareGalleryReaderContext);
  const featured = side && (reader?.featured[side] ? reader.featured[side] === item.id : first);
  const link = useRef<HTMLAnchorElement>(null);
  const [visible, setVisible] = useState(false);
  const [intent, setIntent] = useState(false);
  const [hovered, setHovered] = useState(false);
  const { videoRef, playbackAttempt, events, videoReady } = useExampleCardPlayback(
    item.preview ?? item.video, visible && intent && !reader?.isOpen, true,
    { targetRef: link, interested: hovered, src: item.hoverPreview },
  );
  useEffect(() => {
    if (!link.current) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: .25 });
    observer.observe(link.current);
    return () => observer.disconnect();
  }, []);
  return <Link ref={link} href={item.href} prefetch={false}
    onClick={event => {
      if (!reader || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      setIntent(false);
      if (side && !featured) {
        reader.feature(side, item.id);
        return;
      }
      reader.open(item);
    }}
    className="compare-gallery-video"
    aria-current={featured || undefined}
    aria-haspopup={reader && (!side || featured) ? 'dialog' : undefined}
    aria-label={`${side && !featured ? selectLabel : watchLabel} · ${name}${item.duration > 0 ? ` · ${item.duration} s` : ''}`}
    onPointerEnter={event => {
      if (event.pointerType !== 'mouse') return;
      setHovered(true);
      setIntent(true);
    }} onPointerLeave={() => { setHovered(false); setIntent(false); }}
    onFocus={() => setIntent(true)} onBlur={() => setIntent(false)}>
    <Image src={item.poster} alt={`${watchLabel} · ${name}`} fill unoptimized={isHappyWanGalleryReviewPoster(item.poster) || !isStablePublicMediaUrl(item.poster)} sizes={side ? "(max-width: 1280px) 15vw, 200px" : "(max-width: 700px) 33vw, (max-width: 1100px) 16vw, 200px"} quality={52} className="object-cover" />
    {playbackAttempt ? <video key={playbackAttempt.id} ref={videoRef} src={playbackAttempt.rendition.src}
      muted loop playsInline preload="none" aria-hidden="true" data-examples-card {...events}
      className={`absolute inset-0 h-full w-full object-cover ${videoReady ? 'opacity-100' : 'opacity-0'}`} /> : null}
    <span className="compare-gallery-play"><Play size={16} fill="currentColor" aria-hidden="true" /></span>
    {item.duration > 0 ? <span className="compare-gallery-duration">{item.duration} s</span> : null}
  </Link>;
}
