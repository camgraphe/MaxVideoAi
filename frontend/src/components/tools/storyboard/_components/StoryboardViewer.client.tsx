'use client';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import { shotTime, storyboardCuts } from '@/lib/storyboard-timing';
import { storyboardCellAspect, storyboardGrid, type GridCount } from '@/lib/storyboard-grid';
import type { storyboardPlayback } from '../_lib/storyboard-lineage';
import type { StoryboardExample } from '@/lib/storyboard-example';
import styles from './storyboard-viewer.module.css';

export type ViewerCopy = Record<'exampleLabel' | 'close' | 'frameNotice' | 'outputTitle' | 'pause' | 'play' | 'shotLabel', string>;

type ViewerProps = {
  title: string;
  subtitle: string;
  shots: ReadonlyArray<{ label: string; beat: string; board?: number; aspect?: number }>;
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

export function StoryboardExampleViewer({ example, sheet, ...controls }: Controls & { example: StoryboardExample; sheet: string }) {
  return <VisualBoardViewer {...controls} src={sheet} portrait={false} count={6} example={example} directions={example.directions} />;
}

/** Read the verified original in place. No image optimizer, canvas export, upload or additional job. */
export function VisualBoardViewer({ src, count, sheetAspect, portrait, directions, example, ...controls }: Omit<Controls, 'cuts'> & {
  example?: StoryboardExample;
  cuts?: number[];
  src: string; count: GridCount; portrait: boolean; directions: string[]; sheetAspect?: number;
}) {
  const { cells } = storyboardGrid(count, portrait, sheetAspect);
  const { copy } = controls;
  const cuts = storyboardCuts(count, controls.durationSec, controls.cuts);
  const shots = example?.shots ?? cells.map((_, i) => ({
    label: `${copy.shotLabel} ${i + 1}`,
    beat: directions[i]?.trim() ?? '',
  }));
  return <StoryboardViewer {...controls} cuts={cuts} title={example?.title ?? copy.outputTitle} subtitle={example ? copy.exampleLabel : copy.frameNotice}
    shots={shots} aspectRatio={storyboardCellAspect(count, portrait, sheetAspect)}
    renderFrame={index => <StoryboardFrame src={src} count={count} portrait={portrait} sheetAspect={sheetAspect} index={index} label={shots[index].label} />} />;
}

export function StoryboardFrame({ src, count, portrait, index, label, sheetAspect }: {
  src: string; count: GridCount; portrait: boolean; index: number; label: string; sheetAspect?: number;
}) {
  const { columns, rows, cells } = storyboardGrid(count, portrait, sheetAspect);
  const { x, y } = cells[index];
  // Show the exact panel window. A compensating zoom clips hands and
  // eyelines in portrait, and makes the viewer disagree with the sheet.
  return <div className="absolute inset-0" data-storyboard-frame={index + 1}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={src} alt={label} className="absolute max-w-none"
      style={{ width: `${columns * 100}%`, height: `${rows * 100}%`, left: `-${x * 100}%`, top: `-${y * 100}%` }} />
  </div>;
}

export function StoryboardSceneViewer({ sequence, copy, onClose, start = 0, play = true }: {
  start?: number;
  play?: boolean;
  sequence: NonNullable<ReturnType<typeof storyboardPlayback>>;
  copy: ViewerCopy & Record<'boardLabel' | 'series', string>;
  onClose: () => void;
}) {
  const { frames, durationSec, cuts } = sequence;
  const shots = frames.map(({ board, index }) => {
    return {
      board: board.number, aspect: storyboardCellAspect(board.count, board.portrait, board.sheetAspect),
      label: `${copy.boardLabel} ${board.number} · ${copy.shotLabel} ${index + 1}`,
      beat: board.directions[index] ?? '',
    };
  });
  return <StoryboardViewer shots={shots} title={copy.series} subtitle={copy.frameNotice}
    start={start} play={play} copy={copy} onClose={onClose} cuts={cuts} durationSec={durationSec}
    renderFrame={i => {
      const { board, index } = frames[i];
      return <StoryboardFrame src={board.src} count={board.count} portrait={board.portrait} sheetAspect={board.sheetAspect} index={index} label={shots[i].label} />;
    }} />;
}

function StoryboardViewer({ title, subtitle, shots, cuts, aspectRatio = 16/9, copy, durationSec, start, play, onClose, renderFrame }: ViewerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(start);
  const [playing, setPlaying] = useState(play);
  const count = shots.length;
  const interval = Math.round((cuts[index + 1] - cuts[index]) * 1000);
  const remaining = useRef<number | null>(null);
  const seeking = useRef(false);
  const keyboardSeek = useRef(false);
  useLayoutEffect(() => {
    if (!keyboardSeek.current) return;
    keyboardSeek.current = false;
    dialog.current?.querySelector<HTMLButtonElement>('[data-viewer-shot][aria-pressed=true]')?.focus({ preventScroll: true });
  }, [index]);
  const current = shots[index];
  const ratio = current.aspect ?? aspectRatio;
  const stageRatio = shots.every(shot => (shot.aspect ?? aspectRatio) === ratio) ? ratio : 1;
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
    className={`${styles.viewer} rounded-2xl bg-surface text-text-primary shadow-float backdrop:bg-black/80`}
    style={{ '--stage-aspect': stageRatio, '--frame-aspect': ratio } as CSSProperties}
    onKeyDown={event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        keyboardSeek.current = true;
        jump(index + (event.key === 'ArrowLeft' ? -1 : 1));
      }
    }}>
    <div className={styles.header}>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2 text-sm font-semibold">
          <span>{title} · {durationSec} s</span>
          <span className="whitespace-nowrap text-xs font-normal tabular-nums text-text-secondary">{index + 1} / {count}</span>
        </div>
        <small className="mt-0.5 block text-xs text-text-secondary">{subtitle}</small>
      </div>
      <button type="button" aria-label={copy.close} onClick={() => dialog.current?.close()}><X size={20}/></button>
    </div>
    <div className={styles.screen}>
      <div className={styles.picture}>{renderFrame(index, playing)}</div>
    </div>
    <div className={styles.transport}>
      <button type="button" className={styles.play} aria-label={playing ? copy.pause : copy.play} onClick={toggle}>
        {playing ? <Pause size={19} /> : <Play size={19} />}
      </button>
      <div className={styles.segments}>
        {shots.map((shot, i) => shot.board === current.board && (
          <button type="button" data-viewer-shot key={i} onClick={() => jump(i)} aria-pressed={i === index}
            style={{ flex: cuts[i + 1] - cuts[i] }} aria-label={shot.label + ' · ' + (i + 1) + ' / ' + count}>
            <span/>
          </button>
        ))}
      </div>
    </div>
    <div className={styles.footer}>
      <button type="button" onClick={() => jump(index - 1)}
        aria-label={copy.shotLabel + ' ' + ((index - 1 + count) % count + 1)}><ChevronLeft /></button>
      <div className={styles.captions}>
        {shots.map((shot, i) => <p key={i} aria-hidden={i !== index}>
          <strong>{shotTime(cuts, i)} · {shot.label}</strong>
          {shot.beat && <span>{shot.beat}</span>}
        </p>)}
      </div>
      <button type="button" onClick={() => jump(index + 1)}
        aria-label={copy.shotLabel + ' ' + ((index + 1) % count + 1)}><ChevronRight /></button>
    </div>
  </dialog>;
}
