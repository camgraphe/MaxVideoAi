/* eslint-disable @next/next/no-img-element */
'use client';
import { useEffect, useRef, useState } from 'react';
import { storyboardPlayback, type SceneBoard } from '../_lib/storyboard-lineage';
import { StoryboardSceneViewer } from './StoryboardViewer.client';
import { ArrowLeft, ArrowRight, History, Play } from 'lucide-react';
import type { StoryboardRecentOutput } from '../_hooks/useStoryboardRecentOutputs';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import type { StoryboardSequence } from '@/lib/storyboard-sequence';
import { isGridCount, storyboardGrid } from '@/lib/storyboard-grid';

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
  const grid = storyboardGrid(isGridCount(count) ? count : 6, portrait);
  return <section className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-xl font-bold tracking-tight">{boardHeading(copy.boardLabel, duration, { number, startSec })}</h2>
      <button type="button" className="inline-flex min-h-11 items-center gap-1.5 text-sm" disabled={running} onClick={onBack}>
        <ArrowLeft size={16}/>{copy.returnBoard}
      </button>
    </div>
    <div className={`relative mx-auto overflow-hidden rounded-xl bg-black ${portrait ? 'max-w-[24dvh]' : ''}`}>
      <img src={previous.url} width={previous.width ?? undefined} height={previous.height ?? undefined}
        alt={boardHeading(copy.boardLabel, prior?.durationSec ?? 10, sequence)} className="block h-auto w-full" />
      <div className="absolute bottom-0 right-0 rounded-sm border-[3px] border-white shadow-[0_0_0_3000px_#0007]"
        style={{ width: `${100 / grid.columns}%`, height: `${100 / grid.rows}%` }} />
    </div>
    <div className="flex items-start gap-2 text-sm leading-5 text-text-secondary">
      <ArrowRight size={17} className="mt-0.5 shrink-0" />
      <p><strong className="text-text-primary">{copy.lastShot} {count}. </strong>{copy.continueHelp}</p>
    </div>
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
    if (row) row.scrollLeft = row.scrollWidth;
  }, [currentJobId, boards.length]);
  const revisions = sequence?.revisesJobId;
  const previous = boards[0]?.previous ?? (boards.length ? undefined : sequence?.previousJobId);
  const next = currentJobId ? outputs.filter(item => item.storyboard?.sequence?.previousJobId === currentJobId && item.jobId && !item.storyboard.sequence.revisesJobId) : [];
  if (boards.length < 2 && !previous && !next.length && !revisions) return null;
  const control = 'inline-flex min-h-10 items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-semibold hover:bg-surface-2';
  const playable = boards.length > 1 && boards[0].number === 1 && boards.every(b => b.visual);
  return <nav className="space-y-2" aria-label={copy.series}>
    {boards.length > 1 && <div className="flex flex-wrap items-center justify-between gap-3">
      <div ref={scroller} className="flex min-w-0 flex-1 basis-52 items-center gap-2 overflow-x-auto py-1">
        {boards.map(b => <button key={b.jobId} type="button" disabled={disabled || b.jobId === currentJobId}
          aria-label={`${copy.boardLabel} ${b.number}`} aria-current={b.jobId === currentJobId ? 'step' : undefined}
          className="w-[116px] shrink-0 rounded-lg border border-border p-1 text-left hover:bg-surface-2 aria-[current=step]:border-brand"
          onClick={() => onLocate(b.jobId)}>
          <img alt="" src={b.preview ?? b.src} loading="lazy" className="block h-11 w-full rounded-md bg-black/10 object-contain" />
          <span className="mt-1 flex justify-between gap-1 px-0.5 text-[11px] font-medium tabular-nums">
            <span>{copy.boardLabel} {b.number}</span><span>{b.start}–{b.end} s</span>
          </span>
        </button>)}
      </div>
      {playable && <button className={control} disabled={disabled} type="button" aria-haspopup="dialog"
        onClick={() => setPreview(storyboardPlayback(boards))}>
        <Play size={14} />{copy.playBoards} · {boards[boards.length - 1].end} s
      </button>}
    </div>}
    <div className="flex flex-wrap items-center gap-2 empty:hidden">
      {previous && <button type="button" disabled={disabled} className={control} onClick={() => onLocate(previous)}>
        <ArrowLeft size={14} />{copy.boardLabel} {(boards[0]?.number ?? sequence?.number ?? 2) - 1}
      </button>}
      {revisions && <button type="button" disabled={disabled} className={control} onClick={() => onLocate(revisions)}>
        <History size={14} />{copy.showOriginal}
      </button>}
      {next.map((item, index) => <button key={item.id} type="button" disabled={disabled} className={control} onClick={() => onLocate(item.jobId!)}>
        {copy.boardLabel} {item.storyboard?.sequence?.number}{next.length > 1 ? ` · ${next.length - index}` : ''}<ArrowRight size={14} />
      </button>)}
    </div>
    {preview && <StoryboardSceneViewer sequence={preview} copy={copy} onClose={() => setPreview(undefined)} />}
  </nav>;
}