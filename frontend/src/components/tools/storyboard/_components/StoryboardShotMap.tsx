import { shotTime } from '@/lib/storyboard-timing';
import { StoryboardTiming } from './StoryboardTiming.client';
import { ChevronDown } from 'lucide-react';
import type { StoryboardShotPlan } from '../_lib/storyboard-shot-plan';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';

type StoryboardShotMapProps = {
  copy: StoryboardCopy;
  plan: StoryboardShotPlan;
  disabled: boolean;
  expanded?: boolean;
  cuts: number[];
  onCutsChange: (cuts: number[]) => void;
  onChange: (index: number, value: string) => void;
};

export function StoryboardShotMap({ copy, plan, disabled, onChange, cuts, onCutsChange, expanded }: StoryboardShotMapProps) {
  const filled = plan.shots.filter((shot) => shot.direction?.trim()).length;
  return (
    <details open={expanded} className="group rounded-xl border border-border bg-surface dark:bg-white/[0.03]">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <ChevronDown className="size-4 transition group-open:rotate-180" />
        {copy.shotMapTitle}
        <span className="ml-auto text-xs font-medium tabular-nums text-text-secondary">{filled} / {plan.shots.length}</span>
      </summary>
      <p className="px-4 text-sm leading-5 text-text-secondary">{copy.shotMapEmptyBody}</p>
      <div className="mt-2 px-4"><StoryboardTiming copy={copy} cuts={cuts} onChange={onCutsChange} disabled={disabled} /></div>
      <div className="grid gap-3 p-4 sm:grid-cols-2">
        {plan.shots.map((shot, index) => (
          <label key={shot.id} className="block min-w-0">
            <span className="text-sm font-semibold">{copy.shotLabel} {String(shot.panel).padStart(2, '0')} · {shotTime(cuts, index)}</span>
            <textarea className="mt-1 block w-full resize-y rounded-lg border border-border bg-bg p-2.5 text-sm focus:border-text-primary dark:bg-white/[0.04]"
              disabled={disabled} maxLength={150} rows={3} value={shot.direction ?? ''} placeholder={copy.shotPlaceholder}
              onChange={(event) => onChange(index, event.currentTarget.value)} />
            {shot.dialogueBeat ? <span className="mt-1 block break-words text-xs text-text-secondary">{shot.dialogueBeat}</span> : null}
          </label>
        ))}
      </div>
    </details>
  );
}
