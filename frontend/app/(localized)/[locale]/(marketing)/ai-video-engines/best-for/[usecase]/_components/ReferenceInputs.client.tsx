'use client';

import Image from 'next/image';
import { useId, useRef, useState } from 'react';
import { AudioLines, ArrowLeft, ArrowRight, X } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import type { ReferenceAsset } from '../_lib/best-for-detail-config';
import { text } from '../_lib/best-for-editorial-copy';

const labels = {
  audio: text('Voice sample', 'Extrait de voix', 'Muestra de voz'),
  image: text('Reference image', 'Image de référence', 'Imagen de referencia'),
  prev: text('Previous reference', 'Référence précédente', 'Referencia anterior'),
  next: text('Next reference', 'Référence suivante', 'Referencia siguiente'),
  close: text('Close references', 'Fermer les références', 'Cerrar referencias'),
  open: text('Open', 'Ouvrir', 'Abrir'),
};

export function ReferenceInputs({ assets, name, locale }: { assets: ReferenceAsset[]; name: string; locale: AppLocale }) {
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const ordered = [...assets.filter(file => file.kind === 'image'), ...assets.filter(file => file.kind === 'audio')];
  const label = (index: number) => ordered[index].kind === 'image' ? labels.image[locale] + ' ' + (index + 1) : labels.audio[locale];
  const current = active !== null && ordered[active];
  function step(n: number) {
    setActive(index => ((index ?? 0) + n + ordered.length) % ordered.length);
  }
  if (!ordered.length) return null;
  return <div className="rg-inputs">
    {ordered.map((item, index) => <a key={item.url + index} href={item.url} aria-haspopup="dialog"
      aria-label={[labels.open[locale], item.alt ?? label(index), '·', name].join(' ')}
      onClick={event => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        setActive(index);
        dialog.current?.showModal();
      }}>
        {item.kind === 'image'
          ? <Image fill sizes="68px" alt={item.alt ?? label(index)} src={item.url} />
          : <AudioLines aria-hidden size={21}/>}
    </a>)}
    <dialog ref={dialog} aria-labelledby={title} className="rg-viewer"
      onClose={() => setActive(null)}
      onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}
      onKeyDown={e => {
        if (e.target instanceof HTMLAudioElement) return;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          step(e.key === 'ArrowLeft' ? -1 : 1);
        }
      }}>
      <div>
        <header><h2 id={title} aria-live="polite">{name} · {active !== null && label(active)}</h2>
          <button type="button" aria-label={labels.close[locale]} onClick={() => dialog.current?.close()}><X size={21} /></button>
        </header>
        {current && active !== null && (current.kind === 'image'
          ? <div className="rg-large"><Image key={current.url} fill src={current.url} alt={current.alt ?? label(active)} sizes="(max-width: 1030px) 94vw, 950px" /></div>
          : <div className="rg-audio"><audio src={current.url} aria-label={label(active)} controls preload="none" /></div>)}
        {ordered.length > 1 && <div className="rg-controls">
          <button type="button" aria-label={labels.prev[locale]} onClick={() => step(-1)}><ArrowLeft size={20} /></button>
          <span>{(active ?? 0) + 1} / {ordered.length}</span>
          <button type="button" aria-label={labels.next[locale]} onClick={() => step(1)}><ArrowRight size={20}/></button>
        </div>}
      </div>
    </dialog>
  </div>;
}
