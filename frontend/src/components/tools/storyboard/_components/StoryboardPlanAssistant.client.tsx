'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import type { StoryboardContext } from '@/lib/prompt-assistance/storyboard';
import { shotTime } from '@/lib/storyboard-timing';
import { Button } from '@/components/ui/Button';
import { formatShotList, parseShotList, planningContext, type StoryboardMiloOptions } from '../_lib/storyboard-milo';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import { MiloButton, StoryboardMiloWriter } from './StoryboardMiloWriter.client';

type Props = {
  copy: StoryboardCopy;
  milo: StoryboardMiloOptions;
  scene: StoryboardContext;
  directions: string[];
  disabled: boolean;
};

export function StoryboardPlanAssistant({ copy, milo, scene, directions, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const [review, setReview] = useState<string | null>(null);
  const [kept, setKept] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [applied, setApplied] = useState(false);
  const previousDraft = useRef<string | null>(null);
  const source = JSON.stringify([scene, directions, milo.inputs.map(input => input.ref)]);
  const draft = review ?? formatShotList(scene.count, directions);
  const result = review === null ? null : parseShotList(review, scene.count);
  const label = scene.editShots ? copy.miloRework : copy.planWithMilo;
  const eligible = (i: number) => !scene.editShots || scene.editShots.includes(i + 1);
  const changed = result?.map((value, i) => eligible(i) && value !== directions[i]) ?? [];
  const active = open && (busy || review !== null);
  const updateGate = milo.onPlanBlocked;
  useLayoutEffect(() => {
    updateGate(active);
    return () => updateGate(false);
  }, [updateGate, active]);

  if (!open || !milo.owner) return <div className="flex flex-wrap items-center gap-2 empty:hidden">
    <MiloButton label={label} disabled={disabled} onClick={() => {
      if (!milo.owner) milo.onSignIn();
      else {
        if (source !== previousDraft.current) {
          setReview(null);
          setKept([]);
        }
        setApplied(false);
        setOpen(true);
      }
    }} />
    {applied && <span role="status" className="text-xs text-text-secondary">{copy.miloApplied}</span>}
  </div>;

  const apply = () => {
    if (!result || busy || disabled) return;
    milo.onDirections(result.map((value, i) => !changed[i] || kept.includes(i) ? directions[i] : value));
    setReview(null);
    setKept([]);
    setApplied(true);
    setOpen(false);
  };
  return <section className="min-w-0 space-y-3 rounded-xl border border-border bg-surface p-3 sm:p-4">
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <h3 className="font-semibold">{label}</h3>
      <button type="button" className="inline-flex min-h-10 items-center gap-1" onClick={() => {
        previousDraft.current = source;
        setOpen(false);
        setBusy(false);
      }}>
        <ChevronLeft size={16} />{copy.miloBack}
      </button>
    </div>
    <p className="text-sm text-text-secondary">{scene.editShots ? copy.miloSelectedHelp : copy.miloHint}</p>
    <StoryboardMiloWriter copy={copy} locale={milo.locale} disabled={disabled} draft={draft} onChange={setReview}
      expectedImages={milo.inputs.length} onBlock={setBusy} context={planningContext(milo.owner, scene, milo.config, milo.inputs)}>
      <textarea data-assistance-draft rows={scene.count + 2} aria-label={copy.miloPlanSource} spellCheck={false}
        maxLength={1600} className="block w-full resize-y rounded-xl border border-border bg-bg p-3 text-sm leading-6"
        value={draft} disabled={disabled} onChange={event => setReview(event.currentTarget.value)} />
    </StoryboardMiloWriter>
    {review !== null && !result && <p className="text-sm text-text-secondary" role="status">{copy.miloNeedsList}</p>}
    {result && <fieldset className="min-w-0 space-y-1" disabled={busy || disabled}>
      {result.map((text, i) => eligible(i) && <label key={i} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg p-2 text-sm hover:bg-surface-2">
        <input type="checkbox" className="mt-1 shrink-0 accent-current" aria-label={`${copy.miloSelected} ${i + 1}`} checked={changed[i] && !kept.includes(i)} disabled={!changed[i]}
          onChange={event => setKept(event.currentTarget.checked ? kept.filter(n => n !== i) : [...kept, i])} />
        <span className="min-w-0 break-words"><b>{i + 1} · {shotTime(scene.cuts, i)}</b> {text}
          {changed[i] && directions[i] && <small className="mt-1 block text-text-secondary">{directions[i]}</small>}
        </span>
      </label>)}
      <Button type="button" variant="primary" onClick={apply} disabled={!changed.some((diff, i) => diff && !kept.includes(i))}>
        {scene.editShots ? copy.miloUseSelected : copy.miloApply}
      </Button>
    </fieldset>}
    {active && <p className="text-xs text-text-secondary" role="status">{copy.miloGate}</p>}
  </section>;
}
