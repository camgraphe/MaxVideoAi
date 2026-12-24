/* eslint-disable @next/next/no-img-element */
'use client';
import { useEffect, useRef, useState } from 'react';
import { storyboardPlayback, type SceneBoard } from '../_lib/storyboard-lineage';
import v from './storyboard-film.module.css';
import { StoryboardFrame, StoryboardSceneViewer } from './StoryboardViewer.client';
import { ArrowLeft, ArrowRight, History, Play } from 'lucide-react';
import type { StoryboardRecentOutput } from '../_hooks/useStoryboardRecentOutputs';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import type { StoryboardSequence } from '@/lib/storyboard-sequence';
import { isGridCount, storyboardCellAspect } from '@/lib/storyboard-grid';

export function boardHeading(label: string, duration: number, sequence?: Pick<StoryboardSequence, 'number' | 'startSec'>) {
  const start = sequence?.startSec ?? 0;
  return `${label} ${sequence?.number ?? 1} · ${start}–${start + duration} s`;
}

export function StoryboardContinuationPreview({ previous, copy, duration, onBack, running }: {
  previous: StoryboardRecentOutput;
  copy: StoryboardCopy;
  duration: number;
  onBack: () => void;
  running: boolean;
}) {
  const prior = previous.storyboard;
  const portrait = prior?.orientation === 'portrait';
  const sequence = prior?.sequence;
  const startSec = (sequence?.startSec ?? 0) + (prior?.durationSec ?? 10);
  const number = (sequence?.number ?? 1) + 1;
  const count = prior?.frameCount ?? 6;
  const sheetAspect = previous.width && previous.height ? previous.width / previous.height : prior?.sheetAspect;
  const aspectRatio = isGridCount(count) ? storyboardCellAspect(count, portrait, sheetAspect) : undefined;
  return <section className={v.preceding}>
    <div className={v.previousImage} style={{ aspectRatio }}>
      {isGridCount(count) && prior?.layout === 'visual' ? <StoryboardFrame count={count} index={count - 1} portrait={portrait} sheetAspect={sheetAspect}
        src={previous.url} label={copy.lastShot + ' ' + count}/> : <img alt={copy.lastShot} src={previous.url}/>}
    </div>
    <p><strong>{boardHeading(copy.boardLabel, duration, { number, startSec })}</strong><br/>{copy.continueHelp}</p>
    <button type="button" disabled={running} onClick={onBack}><ArrowLeft size={15}/>{copy.returnBoard}</button>
  </section>;
}

export function StoryboardSequenceNav({ copy, sequence, currentJobId, boards, outputs, disabled, onLocate }: {
  copy: StoryboardCopy;
  sequence?: StoryboardSequence;
  currentJobId: string | null;
  boards: SceneBoard[];
  outputs: StoryboardRecentOutput[];
  disabled: boolean;
  onLocate: (id: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<ReturnType<typeof storyboardPlayback>>();
  useEffect(() => {
    const row = scroller.current;
    if (!row) return;
    const active = row.querySelector<HTMLElement>('[aria-current]');
    if (active) row.scrollLeft += active.getBoundingClientRect().left - row.getBoundingClientRect().left - 12;
  }, [currentJobId, boards.length]);
  const revisions = sequence?.revisesJobId;
  const previous = boards[0]?.previous ?? (boards.length ? undefined : sequence?.previousJobId);
  const next = currentJobId ? outputs.filter(item => item.storyboard?.sequence?.previousJobId === currentJobId && item.jobId && !item.storyboard.sequence.revisesJobId) : [];
  if (boards.length < 2 && !previous && !next.length && !revisions) return null;
  const playable = boards.length > 1 && boards[0].number === 1 && boards.every(b => b.visual);
  const simple = playable && boards.length <= 3 && !previous && !revisions && !next.length;
  const duration = boards.at(-1)?.end;
  return <nav className={v.sequence} data-board-rail={simple} aria-label={copy.series}>
    {boards.length > 1 && <div ref={scroller} className={v.track}>
      {boards.map(b => <button key={b.jobId} type="button" disabled={disabled || b.jobId === currentJobId}
        aria-label={`${copy.boardLabel} ${b.number}`} aria-current={b.jobId === currentJobId ? 'step' : undefined}
        onClick={() => onLocate(b.jobId)}>
        <img alt="" src={b.preview ?? b.src} loading="lazy" />
        <span>{copy.boardLabel} {b.number}<small>{b.start}–{b.end} s</small></span>
      </button>)}
    </div>}
    {playable && <button className={v.play} disabled={disabled} type="button" aria-haspopup="dialog"
      aria-label={`${copy.playBoards} · ${duration} s`}
      onClick={() => setPreview(storyboardPlayback(boards))}>
      <Play size={14} /><span className={v.playCaption}>{copy.playBoards} ·</span>{duration} s
    </button>}
    {previous && <button type="button" disabled={disabled} onClick={() => onLocate(previous)}>
        <ArrowLeft size={14} />{copy.boardLabel} {(boards[0]?.number ?? sequence?.number ?? 2) - 1}
      </button>}
      {revisions && <button type="button" disabled={disabled} onClick={() => onLocate(revisions)}>
        <History size={14} />{copy.showOriginal}
      </button>}
      {next.map((item, index) => <button key={item.id} type="button" disabled={disabled} onClick={() => onLocate(item.jobId!)}>
        {copy.boardLabel} {item.storyboard?.sequence?.number}{next.length > 1 ? ` · ${next.length - index}` : ''}<ArrowRight size={14} />
      </button>)}
    {preview && <StoryboardSceneViewer sequence={preview}
      copy={preview.frames.every(({ board }) => board.illustration) ? { ...copy, frameNotice: copy.markerHint } : copy}
      onClose={() => setPreview(undefined)} />}
  </nav>;
}
