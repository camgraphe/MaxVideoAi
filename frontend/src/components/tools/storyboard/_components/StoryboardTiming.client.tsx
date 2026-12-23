'use client';
import { useState } from 'react';
import { RotateCcw, Scissors } from 'lucide-react';
import { isGridCount } from '@/lib/storyboard-grid';
import { changeStoryboardCut, MIN_SHOT_TENTHS, shotTime, storyboardCuts } from '@/lib/storyboard-timing';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';

type Props = {
  copy: StoryboardCopy;
  cuts: number[];
  onChange: (cuts: number[]) => void;
  disabled?: boolean;
};

export function StoryboardTiming({ copy, cuts, onChange, disabled }: Props) {
  const count = cuts.length - 1;
  const [cut, setCut] = useState(1);
  if (!isGridCount(count)) return null;
  const active = Math.min(cut, count - 1);
  const original = storyboardCuts(count, cuts[count]);
  const min = (cuts[active - 1] * 10 + MIN_SHOT_TENTHS) / 10;
  const max = (cuts[active + 1] * 10 - MIN_SHOT_TENTHS) / 10;
  const changed = original.some((time, i) => time !== cuts[i]);

  return <fieldset className="min-w-0" disabled={disabled}>
    <legend className="sr-only">{copy.shotTiming}</legend>
    <div className="flex items-center gap-1">
      {cuts.slice(1).map((_, index) => {
        const last = index + 1 === count;
        const next = index + 1;
        const label = `${copy.shotLabel} ${next} · ${shotTime(cuts, index)}`;
        const style = { flexGrow: cuts[index + 1] - cuts[index] };
        const cls = 'group flex min-h-11 min-w-5 flex-1 flex-col items-center justify-center text-[11px] font-medium tabular-nums text-text-secondary';
        const content = <>
          {String(next).padStart(2, '0')}
          <span className="mt-1 block h-2 w-full rounded-sm bg-border group-hover:bg-text-secondary group-aria-pressed:bg-brand" />
        </>;
        if (last) return <span key={index} className={cls} style={style} title={label}>{content}</span>;
        return <button type="button" key={index} aria-label={`${label} · ${copy.cutAt} ${next}`}
          aria-pressed={active === next} className={`${cls} hover:text-text-primary aria-pressed:text-text-primary`}
          style={style} onClick={() => setCut(next)}>{content}</button>;
      })}
    </div>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <label className="flex min-w-0 flex-1 basis-60 flex-wrap items-center gap-x-3 text-xs font-medium tabular-nums">
        <span className="inline-flex items-center gap-1.5">
          <Scissors size={14} aria-hidden />{copy.cutAt} {active} · {cuts[active]} s
        </span>
        <input type="range" min={min} max={max} step="0.1" value={cuts[active]} disabled={min === max}
          aria-label={`${copy.cutAt} ${active}`} aria-valuetext={`${cuts[active]} s`}
          className="h-10 min-w-24 flex-1 cursor-pointer accent-current" onChange={event => onChange(changeStoryboardCut(cuts, active, event.currentTarget.valueAsNumber))} />
      </label>
      <button type="button" className="inline-flex min-h-10 items-center gap-1 text-xs disabled:opacity-50" onClick={() => onChange(original)} disabled={!changed}>
        <RotateCcw size={13} aria-hidden />{copy.resetCuts}
      </button>
    </div>
  </fieldset>;
}
