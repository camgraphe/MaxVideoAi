'use client';

import React, { useRef, useState } from 'react';
import Image from 'next/image';
import type { Board } from './StoryboardExamples';
import type { Playback } from './Film.client';
import type { Language } from './copy';
import labels from './labels.json';
import files from './sources.json';
import tested from './tested.json';

const boardSize = '(min-width: 960px) 380px, (min-width: 710px) 430px, 60vw';
type Props = { board: Board; position: 0 | 1 | 2; locale: Language; film: Playback };
export function Sheet({ board, position, locale, film }: Props) {
  const c = labels[locale];
  const dialog = useRef<HTMLDialogElement>(null);
  const [zoom, setZoom] = useState(false);
  const portrait = position !== 0;
  const title = portrait ? c.caseSub[position - 1] : c.single + ' · 16:9';
  const actions = <button type="button" className="sb-link" onClick={() => {
    setZoom(true);
    dialog.current?.showModal();
  }}>{portrait ? title : c.see} ⤢</button>;
  return <figure className={portrait ? 'sb-sheet' : 'sb-sheet sb-wide-sheet'} id={position === 2 ? 'board-b' : undefined}>
    <figcaption className="sb-cap">
      {portrait ? <>{actions}<a href={board.png} target="_blank" rel="noopener noreferrer">PNG ↓</a></> :
        <><strong>{title}</strong>{actions}</>}
    </figcaption>
    <div className="sb-grid">
      <Image src={board.url} width={board.width} height={board.height} alt={board.alt} sizes={boardSize} />
      <div className="sb-cells" role="group" aria-label={title}>
        {Array.from({ length: 6 }, (_, index) => {
          const n = (position === 2 ? 6 : 0) + index + 1;
          return <button key={n} type="button" aria-label={c.shot + ' ' + n}
            aria-pressed={film.shot === n} onClick={() => film.panel(n)}>
            <span>{String(n).padStart(2, '0')}</span>
          </button>;
        })}
      </div>
    </div>
    {!portrait && <p>{board.caption}</p>}
    <dialog ref={dialog} className="sb-zoom" aria-label={title} onClose={() => setZoom(false)}
      onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <div className="sb-cap">
        <a href={board.png} download>PNG ↓</a>
        <button type="button" onClick={() => dialog.current?.close()}>{c.close} ×</button>
      </div>
      {zoom && <Image src={board.url} alt={board.alt} width={board.width} height={board.height} unoptimized />}
    </dialog>
  </figure>;
}

export function Files({ second = false, locale }: { second?: boolean; locale: Language }) {
  const c = labels[locale];
  const [label, setLabel] = useState(c.copy1);
  const fallback = useRef<HTMLTextAreaElement>(null);
  const text = second ? tested.two : tested.one;
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setLabel(c.copied);
    } catch {
      const area = fallback.current;
      if (!area) return;
      area.hidden = false;
      area.focus();
      area.select();
      setLabel(c.fallback);
    }
  };
  return <div className="sb-files sb-actions">
    <a className="sb-btn" href={second ? files.kit12 : files.kit6}>{second ? c.zip : c.zip1} ↓</a>
    <button type="button" className="sb-btn sb-pale" aria-live="polite" onClick={handleCopy}>{label}</button>
    <a href={second ? '#short' : '#workshop'}>{second ? c.cut : c.begin} ↓</a>
    <textarea readOnly hidden aria-label={c.original} ref={fallback} value={text} />
  </div>;
}
