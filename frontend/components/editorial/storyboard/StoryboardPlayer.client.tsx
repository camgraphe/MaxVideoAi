'use client';

import React from 'react';
import type { EditorialBlock } from '@/lib/editorial/schema';
import { Film, useFilm } from './Film.client';
import { Files, Sheet } from './Board.client';
import { Continuity } from './Continuity.client';
import { StoryboardBridge } from './StoryboardPrompt.client';
import type { Board } from './StoryboardExamples';
import type { Language } from './copy';
import labels from './labels.json';
import files from './sources.json';

type Props = { locale: Language; blocks: EditorialBlock[]; boards: Board[] };
export function StoryboardPlayer({ locale, blocks, boards }: Props) {
  const c = labels[locale];
  const wide = useFilm(0);
  const tall = useFilm(1);
  function replay(index: 0 | 1, number: number) {
    if (!index) wide.panel(number);
    else if (number === 6 || number === 7) tall.play(false, 211);
    else tall.panel(number);
  }

  return <>
    <section className="sb-showcase" id="showcase" aria-label={c.choose}>
      <nav className="sb-jumps">
        <a href="#board-one">{c.six} ↓</a><a href="#board-a">{c.twelve} ↓</a>
      </nav>
      <div className="sb-examples">
        <section id="board-one">
          <div className="sb-feature"><span>{c.left}</span><h2>{boards[0].heading}</h2></div>
          <div className="sb-landscape">
            <div className="sb-output">
              <div className="sb-cap">
                <strong>HappyWan</strong>
                <div className="sb-switch" role="group" aria-label="HappyWan · 16:9">
                  <button type="button" aria-pressed={!wide.edit} onClick={() => wide.play(false)}>{c.raw} · 10 s</button>
                  <button type="button" aria-pressed={wide.edit} onClick={() => wide.play(true)}>{c.film} · 9 s</button>
                </div>
              </div>
              <Film film={wide} locale={locale} />
              <div className="sb-progress" aria-hidden>{[1, 2, 3, 4, 5, 6].map(n =>
                <span key={n} data-current={wide.shot === n || undefined} />)}</div>
              <div className="sb-file-caption">
                <span>{wide.edit ? c.film : c.videoShot}</span>
                <a href={wide.src} target="_blank" rel="noopener noreferrer">{c.viewFile} ↗</a>
              </div>
            </div>
            <Sheet board={boards[0]} position={0} film={wide} locale={locale} />
          </div>
          <Files locale={locale} />
        </section>
        <section id="board-a">
          <div className="sb-feature"><span>{c.right}</span><h2>{boards[1].heading}</h2></div>
          <div className="sb-wall">
            <Sheet board={boards[1]} position={1} film={tall} locale={locale} />
            <Sheet board={boards[2]} position={2} film={tall} locale={locale} />
            <div className="sb-output">
              <div className="sb-cap">
                <strong>HappyWan · 9:16</strong>
                <output aria-live="off">{c.shot} {String(tall.shot).padStart(2, '0')} / 12</output>
              </div>
              <Film film={tall} locale={locale} />
            </div>
          </div>
          <div className="sb-note">
            <p>{boards[2].caption}</p>
            <button type="button" className="sb-link" onClick={() => replay(1, 6)}>{c.playCut} ↻</button>
          </div>
          <Files second locale={locale} />
        </section>
      </div>
      <div className="sb-prompt-link"><a href="#bridge">{c.jump} ↓</a></div>
      <noscript>
        <style>{'.sb-article .sb-play,.sb-article .sb-cells,.sb-article button{display:none!important}'}</style>
        <a href={files.oneEdit}>{c.film} · 9 s</a> · <a href={files.twoEdit}>{c.film} · 15 s</a>
      </noscript>
    </section>
    <Continuity blocks={blocks} locale={locale} boards={boards} onReplay={replay} />
    <StoryboardBridge blocks={blocks} locale={locale} />
  </>;
}
