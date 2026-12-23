'use client';
import Image from 'next/image';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import { shotTime, storyboardCuts } from '@/lib/storyboard-timing';
import { storyboardGrid, visualBoardSize, type GridCount } from '@/lib/storyboard-grid';
import type { StoryboardExample } from '@/lib/storyboard-example';

export type ViewerCopy = Record<'exampleLabel' | 'close' | 'frameNotice' | 'outputTitle' | 'pause' | 'play' | 'shotLabel', string>;

type ViewerProps = {
  title: string;
  subtitle: string;
  shots: ReadonlyArray<{ label: string; beat: string }>;
  portrait?: boolean;
  aspectRatio?: number;
  cuts: number[];
  renderFrame: (index: number, playing: boolean) => ReactNode;
  copy: ViewerCopy;
  durationSec: number;
  start: number;
  play: boolean;
  onClose: () => void;
};

type Controls = Pick<ViewerProps, 'cuts' | 'copy' | 'durationSec' | 'start' | 'play' | 'onClose'>;

export function StoryboardExampleViewer({ example, sheet, ...controls }: Controls & { example: StoryboardExample; sheet?: string }) {
  if (sheet) return <VisualBoardViewer {...controls} src={sheet} portrait={false} count={6} example={example} directions={example.directions} />;
  return <StoryboardViewer {...controls} title={example.title} subtitle={controls.copy.exampleLabel} shots={example.shots}
    renderFrame={(index, playing) => example.shots.map((shot, i) => i === index || playing && i === index + 1 ?
      <Image key={shot.src} src={shot.src} alt={i === index ? shot.beat : ''} fill loading="eager"
        sizes="(max-width: 1024px) 94vw, 1024px" className={i === index ? 'object-contain' : 'invisible object-contain'} /> : null)} />;
}

/** Read the verified original in place. No image optimizer, canvas export, upload or additional job. */
export function VisualBoardViewer({ src, count, portrait, directions, example, ...controls }: Omit<Controls, 'cuts'> & {
  example?: StoryboardExample;
  cuts?: number[];
  src: string; count: GridCount; portrait: boolean; directions: string[];
}) {
  const { columns, rows, cells } = storyboardGrid(count, portrait);
  const { copy } = controls;
  const { width, height } = visualBoardSize(count, portrait, 1536);
  const cuts = storyboardCuts(count, controls.durationSec, controls.cuts);
  const shots = example?.shots ?? cells.map((_, i) => ({
    label: `${copy.shotLabel} ${i + 1}`,
    beat: directions[i]?.trim() ?? '',
  }));
  return <StoryboardViewer {...controls} cuts={cuts} title={example?.title ?? copy.outputTitle} subtitle={example ? copy.exampleLabel : copy.frameNotice}
    shots={shots} portrait={portrait} aspectRatio={(width / columns) / (height / rows)}
    renderFrame={index => {
      const { x, y } = cells[index];
      // Small inset compensates for the template gutters and slight shifts in the rendered dividers.
      return <div className="absolute -inset-[1.65%]" data-storyboard-frame={index + 1}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={shots[index].label} className="absolute max-w-none"
          style={{ width: `${columns * 100}%`, height: `${rows * 100}%`, left: `-${x * 100}%`, top: `-${y * 100}%` }} />
      </div>;
    }} />;
}

function StoryboardViewer({ title, subtitle, shots, portrait, cuts, aspectRatio = 16/9, copy, durationSec, start, play, onClose, renderFrame }: ViewerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(start);
  const [playing, setPlaying] = useState(play);
  const count = shots.length;
  const interval = Math.round((cuts[index + 1] - cuts[index]) * 1000);
  const remaining = useRef<number | null>(null);
  const seeking = useRef(false);
  const current = shots[index];
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    const hide = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);
  useEffect(() => {
    if (!playing) return;
    seeking.current = false;
    const began = performance.now();
    const delay = remaining.current ?? interval;
    let elapsed = false;
    const timer = window.setTimeout(() => {
      elapsed = true;
      remaining.current = null;
      if (index + 1 === count) setPlaying(false);
      else setIndex(index + 1);
    }, delay);
    return () => {
      window.clearTimeout(timer);
      if (!elapsed && !seeking.current) remaining.current = Math.max(1, delay - (performance.now() - began));
    };
  }, [playing, index, interval, count]);

  function jump(next: number) {
    seeking.current = true;
    setPlaying(false);
    setIndex((next + count) % count);
    remaining.current = null;
  }
  function toggle() {
    if (!playing && index + 1 === count && remaining.current === null) setIndex(0);
    setPlaying(value => !value);
  }
  return <dialog ref={dialog} onClose={onClose} aria-label={title}
    className="m-auto w-[94vw] max-w-5xl rounded-2xl bg-surface p-3 text-text-primary shadow-float backdrop:bg-black/80"
    onKeyDown={event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        jump(index + (event.key === 'ArrowLeft' ? -1 : 1));
      }
    }}>
    <div className="mb-2 flex items-center justify-between gap-3 pl-1">
      <span className="text-sm font-semibold">{title} · {durationSec} s<small className="mt-0.5 block text-xs font-normal text-text-secondary">{subtitle}</small></span>
      <button type="button" aria-label={copy.close} className="rounded-full p-2.5 hover:bg-surface-2" onClick={() => dialog.current?.close()}><X /></button>
    </div>
    <div className="relative mx-auto w-full overflow-hidden rounded-xl bg-black"
      style={{ aspectRatio, maxWidth: `${(portrait ? 60 : 62) * aspectRatio}dvh` }}>
      {renderFrame(index, playing)}
    </div>
    <div className="flex items-center gap-2">
      <button type="button" className="rounded-full p-3" aria-label={playing ? copy.pause : copy.play} onClick={toggle}>
        {playing ? <Pause size={19} /> : <Play size={19} />}
      </button>
      <div className="flex flex-1 gap-1">
        {shots.map((shot, i) => (
          <button type="button" key={i} onClick={() => jump(i)} aria-pressed={i === index}
            style={{ flex: cuts[i + 1] - cuts[i] }} className="group min-h-11" aria-label={shot.label + ' · ' + (i + 1) + ' / ' + count}>
            <span className="block h-1.5 rounded-full bg-border group-hover:bg-text-secondary group-aria-pressed:bg-brand" />
          </button>
        ))}
      </div>
      <span className="px-1 text-xs tabular-nums">{index + 1} / {count}</span>
    </div>
    <div className="flex items-center justify-between gap-3">
      <button type="button" className="rounded-full border border-border p-2.5" onClick={() => jump(index - 1)}
        aria-label={copy.shotLabel + ' ' + ((index - 1 + count) % count + 1)}><ChevronLeft /></button>
      <p className="min-w-0 break-words text-sm"><strong>{shotTime(cuts, index)} · {current.label}</strong>{current.beat && ' — ' + current.beat}</p>
      <button type="button" className="rounded-full border border-border p-2.5" onClick={() => jump(index + 1)}
        aria-label={copy.shotLabel + ' ' + ((index + 1) % count + 1)}><ChevronRight /></button>
    </div>
  </dialog>;
}
