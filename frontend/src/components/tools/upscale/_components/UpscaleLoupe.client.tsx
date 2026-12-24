'use client';
import { useId, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { getImageProps } from 'next/image';
import { Move } from 'lucide-react';
import { MarketingHeroImage } from '@/components/marketing/MarketingHeroImage';
import { UPSCALE_INSPECTOR_ART } from '../../toolbox-art';
import type { UpscaleMediaType } from '@/types/tools-upscale';
import { upscaleInspectorCopy } from '../_lib/upscale-inspector';
import styles from './upscale-inspector.module.css';

const centers = { image: [45, 28], video: [62, 21] } as const;

export function UpscaleLoupe({ locale, kind, scale, embedded = false }: {
  locale: string; kind: UpscaleMediaType; scale: number; embedded?: boolean;
}) {
  const help = useId();
  const c = upscaleInspectorCopy(locale);
  const area = useRef<HTMLDivElement>(null);
  const original = centers[kind];
  const point = useRef<{ x: number; y: number }>({ x: original[0], y: original[1] });
  const imageAlt = kind === 'image' ? c.imageAlt : c.videoAlt;
  // Keep the lens and its background on one source, with enough pixels
  // for twofold magnification. Neither pointer movement nor scale reloads it.
  const { props: { src, srcSet, sizes } } = getImageProps({
    src: UPSCALE_INSPECTOR_ART[kind], alt: imageAlt, fill: true,
    sizes: '(max-width: 930px) 200vw, (max-width: 1200px) 120vw, 1440px',
  });
  const magnification = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(scale);
  function move(x: number, y: number) {
    const clamp = (v: number) => Math.max(0, Math.min(100, v));
    point.current = { x: clamp(x), y: clamp(y) };
    area.current?.style.setProperty('--focus-x', `${point.current.x}%`);
    area.current?.style.setProperty('--focus-y', `${point.current.y}%`);
  }
  function drag(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary) return;
    if (event.type === 'pointerdown') {
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
    } else if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width && rect.height) move(100 * (event.clientX - rect.left) / rect.width, 100 * (event.clientY - rect.top) / rect.height);
  }
  function reset() { move(original[0], original[1]); }
  function key(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'Home') { event.preventDefault(); reset(); return; }
    const step = event.shiftKey ? 10 : 2;
    const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
    const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
    if (!dx && !dy) return;
    event.preventDefault();
    move(point.current.x + dx, point.current.y + dy);
  }
  return <div className={embedded ? styles.embedded : styles.loupe} data-loupe={kind}>
    <div className={styles.frame} ref={area} style={{ '--factor': scale } as React.CSSProperties}>
      <MarketingHeroImage src={src} alt={imageAlt} srcSet={srcSet} sizes={sizes} />
      <div className={styles.zoom} aria-hidden="true">
        <MarketingHeroImage src={src} priority={false} srcSet={srcSet} sizes={sizes} />
      </div>
      <span className={styles.lens} aria-hidden="true" />
      <span className={styles.mark} aria-hidden="true">{magnification}×</span>
      <button type="button" className={styles.drag} aria-label={c.zoom} aria-describedby={help} onKeyDown={key}
        onPointerDown={drag} onPointerMove={drag} onClick={event => { if (!event.detail) reset(); }} />
      <span className="sr-only" id={help}>{c.help}</span>
    </div>
    <div className={styles.caption}>
      <span><Move size={16} aria-hidden="true" /> {c.label}</span>
      <button type="button" onClick={reset}>{c.reset}</button>
    </div>
  </div>;
}
