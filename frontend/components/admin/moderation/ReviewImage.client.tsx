'use client';

import Image from 'next/image';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from 'react';
import type { ReviewMedia } from '@/lib/admin/moderation-media';

const useImageLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export type ReviewZoom = {
  scale: number;
  setScale: (value: number) => void;
  focus: MutableRefObject<{ x: number; y: number }>;
};

type Props = {
  media: ReviewMedia;
  label: string;
  zoom: ReviewZoom;
  onError: () => void;
};

function panTo(view: HTMLElement, x: number, y: number) {
  view.scrollTo(view.scrollWidth * x - view.clientWidth / 2, view.scrollHeight * y - view.clientHeight / 2);
}

function changed(offset: number, size: number, visible: number, center: number) {
  const expected = Math.min(size - visible, Math.max(0, size * center - visible / 2));
  return Math.abs(offset - expected) > 1;
}

export function ReviewImage({ media, label, onError, zoom: { scale, setScale, focus } }: Props) {
  const view = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const viewportSize = useRef({ width: 0, height: 0 });
  const drag = useRef<{ id: number; left: number; top: number } | null>(null);
  const [original, setOriginal] = useState(false);
  const [size, setSize] = useState('');
  const [loaded, setLoaded] = useState<string>();
  const [ratio, setRatio] = useState(media.width && media.height ? media.width / media.height : null);
  const preview = !original && scale === 1 && Boolean(media.previewUrl && media.previewUrl !== media.url);

  const source = preview ? media.previewUrl! : media.url;
  const loading = source !== loaded;
  // Next binds its image ref to onError and reassigns src when the ref changes.
  // A fresh callback would redownload no-store media on every load or zoom.
  const fail = useCallback(() => {
    if (preview) setOriginal(true);
    else onError();
  }, [preview, onError]);

  // Size the actual picture, excluding the letterbox areas. The same relative
  // point stays in view on both images after a zoom, resize or full-screen change.
  useImageLayout(() => {
    const viewport = view.current;
    const picture = frame.current;
    if (!viewport || !picture || !ratio) return;
    const fit = () => {
      if (!viewport.clientWidth || !viewport.clientHeight) return;
      viewportSize.current = { width: viewport.clientWidth, height: viewport.clientHeight };
      const width = Math.min(viewport.clientWidth, viewport.clientHeight * ratio) * scale;
      picture.style.width = `${Math.round(width)}px`;
      picture.style.height = `${Math.round(width / ratio)}px`;
      panTo(viewport, focus.current.x, focus.current.y);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [scale, ratio, focus]);

  function sync(source: HTMLDivElement) {
    if (scale === 1 || !source.scrollWidth || !source.scrollHeight) return;
    // Resizing can emit a scroll using the previous picture size before the observer runs.
    if (source.clientWidth !== viewportSize.current.width || source.clientHeight !== viewportSize.current.height) return;
    // Ignore programmatic scrolling, including clamping at the edge of a
    // narrower comparison image. Otherwise the two views fight over focus.
    const movedX = changed(source.scrollLeft, source.scrollWidth, source.clientWidth, focus.current.x);
    const movedY = changed(source.scrollTop, source.scrollHeight, source.clientHeight, focus.current.y);
    if (!movedX && !movedY) return;
    if (movedX) focus.current.x = (source.scrollLeft + source.clientWidth / 2) / source.scrollWidth;
    if (movedY) focus.current.y = (source.scrollTop + source.clientHeight / 2) / source.scrollHeight;
    const stage = source.closest('.review-stage[data-compare]');
    stage?.querySelectorAll<HTMLDivElement>('.review-image').forEach(target => {
      if (target !== source) panTo(target, focus.current.x, focus.current.y);
    });
  }

  return <>
    <div className="review-image" ref={view} aria-busy={loading} data-zoomed={scale > 1 || undefined}
      title={scale === 1 ? 'Double-clic pour agrandir ce détail' : 'Glisse pour te déplacer. Double-clic pour ajuster.'}
      onScroll={event => sync(event.currentTarget)}
      onDoubleClick={event => {
        const bounds = frame.current?.getBoundingClientRect();
        if (scale > 1 || !bounds?.width || !bounds.height) { setScale(1); return; }
        focus.current = {
          x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)),
          y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)),
        };
        setScale(2);
      }}
      onPointerDown={event => {
        if (event.button !== 0 || event.pointerType === 'touch' || scale === 1) return;
        const el = event.currentTarget;
        el.setPointerCapture(event.pointerId);
        drag.current = { id: event.pointerId, left: el.scrollLeft + event.clientX, top: el.scrollTop + event.clientY };
      }}
      onPointerMove={event => {
        const start = drag.current;
        if (start?.id === event.pointerId) {
          event.currentTarget.scrollTo(start.left - event.clientX, start.top - event.clientY);
        }
      }}
      onLostPointerCapture={() => { drag.current = null; }}>
      <div className="review-zoom-area" ref={frame}>
        <Image src={source} alt={label} fill unoptimized priority draggable={false}
          className="object-contain" onError={fail}
          onLoad={event => {
            const image = event.currentTarget;
            setLoaded(source);
            const width = media.width ?? (!preview ? image.naturalWidth : null);
            const height = media.height ?? (!preview ? image.naturalHeight : null);
            if (image.naturalHeight && image.naturalWidth) setRatio(image.naturalWidth / image.naturalHeight);
            setSize(width && height ? `${width} × ${height}` : '');
          }}/>
      </div>
    </div>
    {loading && <span className="review-image-pending" role="status">Chargement de l’image…</span>}
    {size || media.thumbnailOnly ? <small className="review-dimensions">{media.thumbnailOnly ? 'Miniature seule' : size}</small> : null}
  </>;
}
