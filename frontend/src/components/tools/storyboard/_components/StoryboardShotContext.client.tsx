'use client';
import { type ReactNode } from 'react';
import { ChevronDown, CornerUpLeft, Pencil } from 'lucide-react';
import { shotTime } from '@/lib/storyboard-timing';
import { StoryboardDialogue, type DialogueProps } from './StoryboardDialogue.client';
import { shotNumber } from './StoryboardTiming.client';
import s from './storyboard-desk.module.css';

type ScopeProps = {
  audio: DialogueProps;
  selected: number[];
  whole: boolean;
  completing: boolean;
  disabled: boolean;
};

/** Keep the destination of the next message visible even in a long conversation. */
export function StoryboardMessageScope({ audio, selected, whole, disabled, completing, clear }: ScopeProps & { clear: () => void }) {
  const { copy, script } = audio;
  const label = completing ? copy.miloMissing.replace('{count}', String(selected.length)) : whole ? copy.wholeRate : selected.length === 1
    ? copy.shotLabel + ' ' + shotNumber(selected[0]) + ' · ' + shotTime(script.cuts, selected[0] - 1)
    : copy.selectedShots + ' ' + selected.join(', ');
  return <div className={s.scope} data-milo-scope>
    <strong role="status">{label}</strong>
    <button type="button" disabled={disabled} onClick={clear}><CornerUpLeft size={14} aria-hidden/>{copy.clearSelection}</button>
  </div>;
}

export function StoryboardShotContext({ audio, selected, whole, completing, disabled, manual, onManual,
  directions, cues, saved, sample, children }: ScopeProps & {
  manual: boolean;
  onManual: (open: boolean) => void;
  directions: string[];
  cues: string[];
  saved: boolean;
  sample: boolean;
  children: ReactNode;
}) {
  const { copy } = audio;
  if (completing) return <p className={s.selectionText} data-shot-context>{copy.miloKeep}</p>;
  const single = !whole && selected.length === 1;
  const direction = single && directions[selected[0] - 1];
  const cue = single && cues[selected[0] - 1];
  return <fieldset className={s.context} data-shot-context disabled={disabled}>
    {!manual && !audio.open && <div className={s.selectionText}>
      {direction ? <p dir="auto">{direction}</p> : !whole && <p>{single ? copy.miloShotHelp : copy.miloShotsHelp}</p>}
      {cue && <p dir="auto">{cue}</p>}
    </div>}
    {sample && !audio.open && <p className={s.help}>{copy.miloExampleEdit}</p>}
    <button type="button" className={s.sectionToggle} aria-expanded={manual} onClick={() => onManual(!manual)}>
      <Pencil size={15} aria-hidden/>{saved ? copy.editImage : copy.editManually}<ChevronDown size={16} aria-hidden/>
    </button>
    {manual && children}
    {single && <StoryboardDialogue key={audio.index} {...audio}/>}
  </fieldset>;
}
