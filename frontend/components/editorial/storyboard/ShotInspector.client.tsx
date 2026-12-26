'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { cuts, Film, useFilm } from './Film.client';
import type { Board } from './StoryboardExamples';
import type { Language } from './copy';
import edit from './edit-copy.json';
import labels from './labels.json';
import tested from './tested.json';

const requested = [[0, 48, 84, 120, 144, 192], [0, 48, 84, 120, 156, 192, 240, 288, 324, 360, 396, 432]];
type Props = { index: 0 | 1; locale: Language; boards: Board[] };

export function ShotInspector(props: Props) {
  const [open, setOpen] = useState(false);
  const c = edit[props.locale];
  return <details className="sb-fold" id={props.index ? 'inspect' : 'inspect-six'}
    onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{props.index ? c.proof : c.single}</summary>
    {open && <Inspection {...props} />}
  </details>;
}

function Inspection({ index, locale, boards }: Props) {
  const c = edit[locale];
  const l = labels[locale];
  const film = useFilm(index);
  const [selected, setSelected] = useState(0);
  const choose = (n: number) => {
    setSelected(n);
    film.panel(n + 1);
  };
  const n = film.shot && film.started ? film.shot - 1 : selected;
  const [raw, edited] = cuts[index];
  const position = index && n > 5 ? n - 1 : n;
  const board = boards[index ? 1 + Math.floor(n / 6) : 0];
  const columns = index ? 3 : 2;
  const x = n % columns;
  const y = Math.floor(n % 6 / columns);
  const full = index ? tested.two : tested.one;
  const direction = index
    ? full.split(/Shot \d+\. /u)[n + 1]?.split(/ \[\d| Image 2 ·/u)[0]
    : full.split(/\n\n/u)[n + 1]?.split('seconds. ')[1];
  const format = (frame: number) => (frame / 24).toFixed(2).replace('.', locale === 'en' ? '.' : ',');
  const range = (start: number, end: number) => format(start) + '–' + format(end) + ' s';
  const difference = raw[n] - requested[index][n];
  return <div className={'sb-inspect' + (index ? ' sb-twelve' : '')}>
    <div className="sb-inspect-head">
      <p>{index ? c.hint12 : c.hint6}</p>
      <div role="group" aria-label={c.select} className="sb-shots">
        {requested[index].map((_, i) => <button type="button" aria-pressed={i === n} key={i}
          aria-label={l.shot + ' ' + (i + 1)} onClick={() => choose(i)}>{String(i + 1).padStart(2, '0')}</button>)}
      </div>
    </div>
    <div className="sb-inspect-images">
      <figure>
        <div className="sb-inspect-crop">
          <Image unoptimized src={board.url} alt={board.alt} width={board.width} height={board.height}
            style={{ width: columns * 100 + '%', transform: 'translate(' + (-100 * x / columns) + '%, ' + (-100 * y * columns / 6) + '%)' }} />
        </div>
        <figcaption>{c.grid} · {l.shot} {n + 1}</figcaption>
      </figure>
      <figure>
        <Film film={film} locale={locale} onStart={() => choose(n)} />
        <figcaption><button type="button" className="sb-link" onClick={() => choose(n)}>{c.replay} ↻</button></figcaption>
      </figure>
    </div>
    <div className="sb-measured">
      <dl>
        <div><dt>{c.requested}</dt><dd>{format(requested[index][n])} s</dd></div>
        <div><dt>{c.firstFrame}</dt><dd>{format(raw[n])} s · {difference > 0 ? '+' : ''}{difference} {Math.abs(difference) === 1 ? c.frame : c.frames}</dd></div>
        <div><dt>{c.originalClip}</dt><dd>{range(raw[n], raw[n + 1])}</dd></div>
        <div><dt>{c.edited}</dt><dd>{index && n === 5 ? c.omitted : range(edited[position], edited[position + 1])}</dd></div>
      </dl>
      <h3>{c.direction}</h3>
      <p lang="en">{direction}</p>
      <details>
        <summary>{c.all}</summary>
        <pre lang="en" tabIndex={0}>{full}</pre>
      </details>
    </div>
  </div>;
}
