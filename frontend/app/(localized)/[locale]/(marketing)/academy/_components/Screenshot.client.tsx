'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Maximize2, X, ZoomIn, ZoomOut } from 'lucide-react';
import Image from 'next/image';
import type { AppLocale } from '@/i18n/locales';
import type { View } from '@/lib/academy/visuals';
import { screenCopy } from '../_lib/screen-copy';

type Props = { id: string; locale: AppLocale; views: View[] };
const group = { en: 'Views for this step', fr: 'Vues de cette étape', es: 'Vistas de este paso' };

function Target({ focus }: Pick<View, 'focus'>) {
  if (!focus) return null;
  const [x, y, w, h] = focus;
  return <span aria-hidden style={{ left: x + '%', top: y + '%', width: w + '%', height: h + '%' }} />;
}

export function Screenshot({ id, locale, views }: Props) {
  const copy = screenCopy[locale];
  const modal = useRef<HTMLDialogElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState(false);
  const view = views[active];
  const [x, y, w, h] = view.focus ?? [0, 0, 100, 100];
  const Icon = zoom ? ZoomOut : ZoomIn;
  const imageWidth = zoom
    ? 'clamp(150%, ' + view.w + 'px, max(1440px, 180%))'
    : 'min(100%, ' + view.w + 'px, ' + (64 * view.w / view.h) + 'dvh)';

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
    <div className="academy-views">
      {views.length > 1 && <div className="academy-view-switch" role="group" aria-label={group[locale]}>
        {views.map((item, index) => (
          <a key={index} href={item.file} target="_blank" rel="noopener noreferrer"
            aria-current={index === active ? 'true' : undefined} aria-controls={id}
            onClick={event => {
              if (event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return;
              event.preventDefault();
              setActive(index);
            }}>{item.title}</a>
        ))}
      </div>}
      <figure id={id}>
        <a href={view.file} target="_blank" rel="noopener noreferrer" className="academy-view" aria-haspopup="dialog"
          aria-label={copy.zoom + ' · ' + view.alt}
          onClick={event => {
            if (event.ctrlKey || event.shiftKey || event.metaKey || event.altKey || !modal.current?.showModal) return;
            event.preventDefault();
            setZoom(Boolean(view.focus) || window.matchMedia('(max-width: 760px)').matches);
            setOpen(true);
            modal.current.showModal();
          }}>
          <Image unoptimized loading="lazy" decoding="async" src={view.file} width={view.w} height={view.h} alt={view.alt} />
          <Target focus={view.focus} />
        </a>
        <figcaption aria-live="polite">
          {view.caption}
          <Maximize2 size={14} aria-hidden />
        </figcaption>
      </figure>
      <dialog className="academy-dialog" ref={modal} aria-labelledby={id + '-title'} onClose={() => setOpen(false)}
        onClick={event => { if (event.target === event.currentTarget) modal.current?.close(); }}>
        <div>
          <div className="academy-dialog-bar">
            <strong id={id + '-title'}>{view.title}</strong>
            <button type="button" aria-label={copy.close} onClick={() => modal.current?.close()}><X size={21} aria-hidden /></button>
          </div>
          {open && (
            <div className="academy-viewport" ref={viewport} data-zoom={zoom} tabIndex={zoom ? 0 : undefined}
              role="region" aria-label={view.title}>
              <div style={{ width: imageWidth }}>
                <Image unoptimized loading="eager" src={view.file} width={view.w} height={view.h} alt={view.alt} />
                <Target focus={view.focus} />
              </div>
            </div>
          )}
          <div className="academy-dialog-bar">
            <button type="button" onClick={() => setZoom(value => !value)}>
              <Icon size={18} aria-hidden />{zoom ? copy.fit : copy.zoom}
            </button>
            <a href={view.file} target="_blank" rel="noopener noreferrer">{copy.original}<ArrowUpRight size={17} aria-hidden /></a>
          </div>
          <p className="academy-caption">{view.caption}</p>
        </div>
      </dialog>
    </div>
  );
}
