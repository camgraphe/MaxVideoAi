'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ScanSearch, X, ZoomIn, ZoomOut } from 'lucide-react';
import Image from 'next/image';
import type { AppLocale } from '@/i18n/locales';
import { screenPath, type LessonScreen } from '@/lib/academy/screens';
import { screenCaption, screenCopy } from '../_lib/screen-copy';

type Props = { id: string; step: number; locale: AppLocale; title: string; screen: LessonScreen };

export function Screenshot({ id, step, locale, title, screen }: Props) {
  const copy = screenCopy[locale];
  const modal = useRef<HTMLDialogElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [x, y, w, h] = screen.focus;
  const src = screenPath(id, step);
  const preview = screen.inline === true;
  const caption = `screen-title-${step}`;
  const Icon = zoom ? ZoomOut : ZoomIn;
  const note = screenCaption(locale, id, step, screen, zoom);
  const imageWidth = zoom
    ? `clamp(140%, ${screen.width}px, max(1280px, 155%))`
    : `min(100%, ${screen.width}px, ${64 * screen.width / screen.height}dvh)`;

  useEffect(() => {
    const box = viewport.current;
    if (!box || !open || !zoom) return;
    function center() {
      if (!box) return;
      box.scrollLeft = box.scrollWidth * (x + w / 2) / 100 - box.clientWidth / 2;
      box.scrollTop = box.scrollHeight * (y + h / 2) / 100 - box.clientHeight / 2;
    }
    center();
    const observer = new ResizeObserver(center);
    observer.observe(box);
    return () => observer.disconnect();
  }, [open, zoom, x, y, w, h]);

  return (
    <>
      <a href={src} className="academy-screen-link" data-preview={preview || undefined} aria-haspopup="dialog" aria-label={`${copy.show} · ${title}`}
        onClick={event => {
          if (event.ctrlKey || event.shiftKey || event.metaKey || event.altKey || !modal.current?.showModal) return;
          event.preventDefault();
          setZoom(window.matchMedia('(max-width: 760px)').matches);
          setOpen(true);
          modal.current.showModal();
        }}>
        {preview ? <Image unoptimized src={'/academy-media/' + id + '/control-' + step + '.webp'} width={496} height={124} alt={screen.label || title} /> : null}
        <span><ScanSearch size={16} aria-hidden />{copy.show}</span>
      </a>
      <dialog className="academy-dialog" ref={modal} aria-labelledby={caption} onClose={() => setOpen(false)}
        onClick={event => { if (event.target === event.currentTarget) modal.current?.close(); }}>
        <div>
          <div className="academy-dialog-bar">
            <div>
              <strong id={caption}>{title}</strong>
              <p>{copy.source[screen.source]}{screen.label ? <> · <span lang="en">{screen.label}</span></> : null}</p>
            </div>
            <button type="button" aria-label={copy.close} onClick={() => modal.current?.close()}><X size={21} aria-hidden /></button>
          </div>
          {open ? (
            <div className="academy-viewport" ref={viewport} data-zoom={zoom} tabIndex={zoom ? 0 : undefined}
              role="region" aria-label={title}>
              <div style={{ width: imageWidth }}>
                <Image unoptimized loading="eager" src={src} width={screen.width} height={screen.height} alt={screen.label || title} />
                <span aria-hidden style={{ left: x + '%', top: y + '%', width: w + '%', height: h + '%' }} />
              </div>
            </div>
          ) : null}
          <div className="academy-dialog-bar">
            <button type="button" onClick={() => setZoom(value => !value)}>
              <Icon size={18} aria-hidden />{zoom ? copy.fit : copy.zoom}
            </button>
            <a href={src} target="_blank" rel="noopener noreferrer">{copy.original}<ArrowUpRight size={17} aria-hidden /></a>
          </div>
          {note ? <p className="academy-caption">{note}</p> : null}
        </div>
      </dialog>
    </>
  );
}
