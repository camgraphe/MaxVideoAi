import React from 'react';
import type { CreatorToolId } from '@/lib/toolbox/creator-availability';

// One hint for the preload and every copy of the artwork. A width media query
// flips twice in WebKit at 768px when the 12px scrollbar moves the page across
// the 760px breakpoint. Viewport units stay constant. Keep the full-width slot
// (44px gutters) through 772px, taper to the 1.55/2.45 desktop column by 795px,
// and bound the slot at the largest desktop hero.
export const CREATOR_HERO_SIZES = 'min(880px, clamp(64vw - 100px, 16 * (820px - 100vw), 100vw - 44px))';

/** Authored presentation art. Never an operation result, owned input, or provider benchmark. */
export function CreatorArtwork({ id, alt, priority = false, className, sizes = '(max-width: 760px) 100vw, 60vw' }: {
  id: CreatorToolId; alt: string; priority?: boolean; className?: string; sizes?: string;
}) {
  const base = `/assets/tools/creator-art/${id}`;
  // Authored WebP variants are already bounded/responsive; no second optimizer request.
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={className} src={`${base}-960.webp`} srcSet={`${base}-640.webp 640w, ${base}-960.webp 960w, ${base}-1536.webp 1536w`}
    sizes={sizes} width={1536} height={1024} alt={alt} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} decoding="async" />;
}
