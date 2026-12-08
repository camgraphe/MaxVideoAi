'use client';

import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Play } from 'lucide-react';
import { isHappyWanGalleryReviewPoster, isHappyWanGalleryReviewWatchPath } from '@/lib/happywan-gallery-review-paths';
import { buildWatchAnchorText } from './examples-gallery-helpers';
import type { ExampleGalleryVideo } from './examples-gallery-types';
import { galleryVideoRatio } from './examples-discovery-layout';
import { useExampleCardPlayback } from './useExampleCardPlayback';
import styles from './examples-masonry.module.css';

type Props = {
  video: ExampleGalleryVideo; locale: string; altText: string; detailsCtaLabel: string;
  priceSlot?: ReactNode;
  prioritizePoster: boolean; noPreviewLabel: string; audioAvailableLabel: string;
  requested: boolean; hoverIntent?: boolean; frame?: 'lead'|'portrait'|'side';
  onVisibility: (id:string,visible:boolean)=>void; onIntent:(id:string|null)=>void;
  onOpen?:(video:ExampleGalleryVideo)=>void;
};
export function ExampleGalleryCard({video,locale,altText,detailsCtaLabel,prioritizePoster,noPreviewLabel,audioAvailableLabel,
  requested,hoverIntent=false,frame,onVisibility,onIntent,onOpen,priceSlot}:Props) {
  const cardRef=useRef<HTMLDivElement>(null);
  const {videoRef,playbackAttempt,events,videoReady}=useExampleCardPlayback(video.previewVideoUrl??null,requested,false,{
    targetRef:cardRef, interested:hoverIntent, src:video.hoverPreviewVideoUrl,
  });
  const isReview=isHappyWanGalleryReviewWatchPath(video.href);
  const watchLabel=locale==='fr'?'Voir la vidéo':locale==='es'?'Ver el vídeo':'Watch video';
  const watchAnchorText=isReview?`${watchLabel} · ${video.sourcePromptExcerpt ?? video.engineLabel}`:buildWatchAnchorText(locale,video);
  const ratio=galleryVideoRatio(video);
  // The desktop vw branch makes Next include small srcset widths; CSS caps portrait cards at ratio × 340px.
  const posterSizes=frame==='lead'?'(max-width: 767px) 100vw, 55vw'
    :frame==='portrait'?'(max-width: 767px) 36vw, 18vw'
    :frame==='side'?'(max-width: 767px) 58vw, 28vw'
    :ratio<0.8?`(max-width: 767px) 100vw, (max-width: 1024px) 25vw, ${Math.ceil(ratio*340)}px`
    :'(max-width: 767px) 100vw, 33vw';
  useEffect(()=>{
    const node=cardRef.current;if(!node)return;
    const observer=new IntersectionObserver(([entry])=>onVisibility(video.id,entry.isIntersecting),{threshold:0.4});
    observer.observe(node);return ()=>{observer.disconnect();onVisibility(video.id,false);};
  },[video.id,onVisibility]);
  const open=(event:MouseEvent<HTMLAnchorElement>)=>{
    if(!onOpen||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return;
    event.preventDefault();onOpen(video);
  };
  return <div ref={cardRef} className={styles.card} data-frame={frame} style={frame?undefined:{aspectRatio:ratio}}
    onMouseEnter={()=>onIntent(video.id)} onMouseLeave={()=>onIntent(null)} onFocus={()=>onIntent(video.id)} onBlur={()=>onIntent(null)}>
    <Link href={video.href} onClick={open} prefetch={false} aria-label={watchAnchorText}
      className={styles.watchLink} data-analytics-event="cta_click" data-analytics-cta-name="view_example_details" data-analytics-cta-location="examples_gallery">
      {video.rawPosterUrl ? <Image src={video.rawPosterUrl} alt={altText} fill unoptimized={isHappyWanGalleryReviewPoster(video.rawPosterUrl)}
        className={frame==='side'?styles.crop:styles.native} sizes={posterSizes}
        quality={52} priority={prioritizePoster}
        loading={prioritizePoster || frame ? 'eager' : 'lazy'}
        fetchPriority={prioritizePoster ? 'high' : frame ? 'auto' : undefined} />
        : <span className={styles.empty}>{noPreviewLabel}</span>}
      {playbackAttempt ? <video key={playbackAttempt.id} ref={videoRef} src={playbackAttempt.rendition.src}
        muted loop playsInline preload="none" aria-hidden="true" data-examples-card {...events}
        className={`${frame==='side'?styles.crop:styles.native} ${videoReady?styles.playing:styles.waiting}`} />:null}
      <span className={styles.playIcon} aria-hidden="true"><Play size={18} fill="currentColor" /></span>
      <span className={styles.caption}>
        <strong>{video.engineLabel}</strong><span>{video.aspectRatio??'Auto'} · {video.durationSec} s</span>
        {video.title ? <span className={styles.promptExcerpt}>{video.title}</span> :
          video.sourcePromptExcerpt ? <span className={styles.promptExcerpt} data-example-prompt>{video.sourcePromptExcerpt}</span> : null}
        {priceSlot !== undefined ? <span className={styles.priceSlot}>{priceSlot}</span>
          : video.priceLabel && <span>{video.priceLabel}</span>}
        <p aria-hidden="true" className={styles.detailLabel}>{isReview?watchLabel:detailsCtaLabel} ↗</p>
      </span>
      {video.hasAudio?<span className="sr-only">{audioAvailableLabel}</span>:null}
    </Link>
  </div>;
}
