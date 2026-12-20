'use client';

import { useEffect, useRef, useState } from 'react';
import { Minus, Plus, X, ZoomIn } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import { clock } from '@/lib/academy/copy';

const labels = {
  en: ['Enlarge this frame', 'Fit', 'Zoom in', 'Zoom out', 'Close', 'Select a detail to enlarge it.'],
  fr: ['Agrandir cette image', 'Ajuster', 'Agrandir', 'Réduire', 'Fermer', 'Sélectionnez un détail pour l’agrandir.'],
  es: ['Ampliar el fotograma', 'Ajustar', 'Acercar', 'Alejar', 'Cerrar', 'Selecciona un detalle para ampliarlo.'],
};

// Pause and read a gesture from the decoded frame. Never request another video or export pixels.
export function LessonFrame({ locale }: { locale: AppLocale }) {
  const [title, fit, more, less, close, hint] = labels[locale];
  const [ready, setReady] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [stamp, setStamp] = useState('');
  const [caption, setCaption] = useState({ lang: '', text: '' });
  const canvas = useRef<HTMLCanvasElement>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  const player = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const video = document.querySelector<HTMLVideoElement>('#watch video');
    if (!video || !window.HTMLDialogElement?.prototype.showModal) return;
    player.current = video;
    const update = () => setReady(video.readyState >= 2 && video.videoWidth > 0 && !video.error);
    const events = ['loadeddata', 'seeked', 'playing', 'pause', 'emptied', 'error'];
    events.forEach(event => video.addEventListener(event, update));
    update();
    return () => events.forEach(event => video.removeEventListener(event, update));
  }, []);

  function inspect() {
    const video = player.current;
    const frame = canvas.current;
    if (!video || !frame || video.readyState < 2 || video.seeking || video.error) return;
    video.pause();
    const context = frame.getContext('2d', { alpha: false });
    if (!context) return;
    frame.width = video.videoWidth;
    frame.height = video.videoHeight;
    context.drawImage(video, 0, 0);
    const track = Array.from(video.textTracks).find(item => item.mode === 'showing');
    const words = Array.from(track?.activeCues ?? []).map(cue => (cue as VTTCue).text).join(' ');
    setCaption({ lang: track?.language || locale, text: words });
    setStamp(clock(video.currentTime));
    setZoom(1);
    modal.current?.showModal();
  }

  function adjust(scale: number, x?: number, y?: number) {
    const box = pane.current;
    const frame = canvas.current;
    if (!box || !frame) return;
    const rect = frame.getBoundingClientRect();
    const area = box.getBoundingClientRect();
    const px = ((x ?? area.left + area.width / 2) - rect.left) / rect.width;
    const py = ((y ?? area.top + area.height / 2) - rect.top) / rect.height;
    setZoom(scale);
    requestAnimationFrame(() => {
      box.scrollLeft = px * frame.offsetWidth - box.clientWidth / 2;
      box.scrollTop = py * frame.offsetHeight - box.clientHeight / 2;
    });
  }

  return (
    <>
      {ready && <button className="academy-inspect" type="button" onClick={inspect} aria-haspopup="dialog">
        <ZoomIn size={16} aria-hidden />{title}
      </button>}
      <dialog className="academy-dialog academy-frame" ref={modal} aria-label={title} onClose={() => {
        if (canvas.current) canvas.current.width = 0;
      }} onClick={event => { if (event.target === event.currentTarget) modal.current?.close(); }}>
        <div className="academy-dialog-bar">
          <time>{stamp}</time>
          <div>
            <button type="button" aria-label={less} disabled={zoom === 1} onClick={() => adjust(zoom / 2)}><Minus size={17} /></button>
            <button type="button" aria-label={fit} onClick={() => adjust(1)}>{zoom === 1 ? fit : zoom + '×'}</button>
            <button type="button" aria-label={more} disabled={zoom === 4} onClick={() => adjust(zoom * 2)}><Plus size={17} /></button>
          </div>
          <button type="button" aria-label={close} onClick={() => modal.current?.close()}><X size={20} /></button>
        </div>
        <div className="academy-frame-pane" role="region" aria-label={title} tabIndex={0} ref={pane}>
          <canvas role="img" aria-label={title + ' · ' + stamp} ref={canvas} style={{ width: zoom * 100 + '%' }}
            onClick={event => adjust(zoom === 4 ? 1 : zoom * 2, event.clientX, event.clientY)} />
        </div>
        <p className="academy-caption" lang={caption.text ? caption.lang : locale}>{caption.text || hint}</p>
      </dialog>
    </>
  );
}
