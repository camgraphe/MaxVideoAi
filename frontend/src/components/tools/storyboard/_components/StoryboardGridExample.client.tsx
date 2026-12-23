'use client';

import Image from 'next/image';
import { useState } from 'react';
import { Maximize2 } from 'lucide-react';
import type { StoryboardExample } from '@/lib/storyboard-example';
import { storyboardGrid, visualBoardSize, type GridCount } from '@/lib/storyboard-grid';
import { shotTime } from '@/lib/storyboard-timing';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';

type Props = {
  copy: StoryboardCopy;
  example: StoryboardExample;
  count: GridCount;
  portrait: boolean;
  cuts: number[];
  sheet?: string;
  onEnlarge: (index: number) => void;
};

function number(index: number) {
  return String(index + 1).padStart(2, '0');
}

export function StoryboardGridExample({ copy, example, count, portrait, cuts, sheet, onEnlarge }: Props) {
  const { columns, rows } = storyboardGrid(count, portrait);
  const { width, height } = visualBoardSize(count, portrait, 1536);
  const [active, setActive] = useState(0);
  const current = example.shots[active];
  return <div className={portrait ? 'sm:grid sm:grid-cols-[minmax(0,39%)_1fr] sm:items-center sm:gap-6' : ''}>
    <div className={`relative mx-auto w-full overflow-hidden rounded-xl bg-black ${portrait ? 'max-w-[30dvh]' : ''}`}
      style={{ aspectRatio: `${width}/${height}` }}>
      {sheet && <Image src={sheet} alt="" fill priority sizes="(max-width: 1023px) 96vw, (min-width: 1650px) 1040px, 62vw" />}
      <ol className="absolute inset-0 grid gap-0.5 sm:gap-1" data-board-grid={count} style={{
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
      }}>
        {example.shots.map((shot, index) => <li key={shot.src} className="min-w-0">
          <button type="button" className="group relative block h-full w-full overflow-hidden focus-visible:outline focus-visible:-outline-offset-4 focus-visible:outline-white"
            aria-label={`${copy.enlarge} · ${number(index)} · ${shotTime(cuts, index)} · ${shot.beat}`} onFocus={() => setActive(index)}
            onMouseEnter={() => setActive(index)} onClick={() => { setActive(index); onEnlarge(index); }}>
            {!sheet && <Image src={shot.src} alt="" fill sizes={portrait ? '155px' : '(max-width: 1023px) 45vw, (min-width: 1650px) 512px, 30vw'}
              priority={index === 0} style={{ objectPosition: shot.position }}
              className="object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.035]" />}
            <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white sm:bottom-2 sm:left-2 sm:text-xs">
              {number(index)}
              {!portrait && <span className="ml-1.5 hidden font-normal sm:inline">{shotTime(cuts, index)}</span>}
            </span>
            <Maximize2 aria-hidden className="absolute right-2 top-2 size-7 rounded-lg bg-black/60 p-1.5 text-white opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />
          </button>
        </li>)}
      </ol>
    </div>
    <p className={`mt-3 min-h-10 text-sm leading-5 text-text-secondary ${portrait ? 'sm:hidden' : ''}`}>
      <strong className="font-semibold text-text-primary">{number(active)} · {shotTime(cuts, active)} · {current.label}</strong> — {current.beat}
    </p>
    {portrait && <ol className="hidden sm:grid sm:gap-1">
      {example.shots.map((shot, i) => <li key={shot.src}>
        <button type="button" className="w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-surface-2"
          onFocus={() => setActive(i)} onClick={() => onEnlarge(i)}>
          <strong className="block font-semibold">{number(i)} · {shotTime(cuts, i)} · {shot.label}</strong>
          <span className="text-text-secondary">{shot.beat}</span>
        </button>
      </li>)}
    </ol>}
  </div>;
}
