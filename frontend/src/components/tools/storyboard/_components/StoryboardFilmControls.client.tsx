'use client';
import { useState } from 'react';
import { Check, ChevronDown, Copy, GalleryHorizontalEnd } from 'lucide-react';
import type { PlannedBoards } from '@/lib/storyboard-script';
import type { StoryboardFilmPreview } from '../_lib/storyboard-film-preview';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import { filmTimes } from '@/lib/storyboard-film';
import s from './storyboard-desk.module.css';
import v from './storyboard-film.module.css';

export function boardCountLabel(copy: StoryboardCopy, count: number) {
  return count === 1 ? copy.oneBoard : copy.moreBoards.replace('{count}', String(count));
}

export function StoryboardBoardCount({ copy, amount, current, onPlan, canSplit, example }: {
  copy: StoryboardCopy; amount: PlannedBoards; current: number; onPlan: (n: PlannedBoards, preset: boolean) => void;
  canSplit: boolean; example: boolean;
}) {
  if (current > 3 || (example && !canSplit && amount === 1)) return null;
  return <div className={v.choice}>
    <label className={v.picker}>
      <GalleryHorizontalEnd size={16} aria-hidden />
      {boardCountLabel(copy, amount)}<ChevronDown size={14} aria-hidden />
      <select aria-label={copy.planLabel} title={copy.planLabel} value={amount}
        onChange={event => {
          const value = event.currentTarget.value;
          onPlan(value === '45' ? 3 : Number(value) as PlannedBoards, value === '45');
        }}>
        {([1, 2, 3] as const).map(n =>
          <option value={n} key={n} disabled={n < current && !example}>{boardCountLabel(copy, n)}</option>)}
        {canSplit && <option value="45">{copy.featureChoice}</option>}
      </select>
    </label>
    {example && canSplit && amount === 1 && <button className={s.inline} type="button" onClick={() => onPlan(3, true)}>
      {copy.filmExample}
    </button>}
  </div>;
}

export function StoryboardSchedule({ copy, total, current, starts, duration, estimate, onContinue }: {
  copy: StoryboardCopy; total: PlannedBoards; current: number; starts: number[]; duration: number;
  estimate?: string | null; onContinue?: () => void;
}) {
  if (total < 2 || current > total) return null;
  const previous = current - 1;
  if (starts.length !== previous) return null;
  const ranges = filmTimes([...starts, ...Array(total - previous).fill(duration)]);
  const order = copy.boardNow.replace('{i}', String(current)).replace('{count}', String(total));
  return <section className={v.plan} aria-label={order}>
    <div className={v.ranges} data-storyboard-schedule>
      {ranges.map(({ start:from, end }, i) => {
        const label = <><b>{String(i + 1).padStart(2, '0')}</b>{from}–{end} s</>;
        // Only offer the immediate continuation after its image is ready.
        if (onContinue && i === current) return <button type="button" key={i} onClick={onContinue}>{label}</button>;
        return <span key={i} aria-current={i + 1 === current ? 'step' : undefined}>
          {i < previous && <Check size={13} aria-hidden/>}{label}
        </span>;
      })}
      <strong>{ranges.at(-1)!.end} s</strong>
    </div>
    {!onContinue && current === 1 && <p>{estimate && current === 1 ?
      copy.estimateAll.replace('{count}', String(total)).replace('{price}', estimate) : copy.planHint}</p>}
  </section>;
}

/** An exact copy of the sequence shown in the Create handoff. */
export function StoryboardFilmPrompt({ copy, film }: { copy: StoryboardCopy; film: StoryboardFilmPreview }) {
  const [copied, setCopied] = useState('');
  const prompt = film.prompt;
  if (!prompt) return null;
  const seconds = film.cuts.at(-1);
  return <details className={v.full} data-film-prompt>
    <summary><ChevronDown size={14}/>{copy.filmPrompt} · {seconds} s</summary>
    <textarea aria-label={copy.filmPrompt} rows={8} value={prompt} readOnly onFocus={event => event.currentTarget.select()}/>
    <button className={s.inline} type="button" onClick={async event => {
      const field = event.currentTarget.previousElementSibling as HTMLTextAreaElement;
      try { await navigator.clipboard.writeText(prompt); setCopied(prompt); }
      catch { field.focus(); field.select(); }
    }}><Copy size={14}/>{copied === prompt ? copy.copied : copy.copyPrompt}</button>
  </details>;
}
