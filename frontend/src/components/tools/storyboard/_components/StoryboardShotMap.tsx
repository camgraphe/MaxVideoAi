'use client';
import { X } from 'lucide-react';
import type { StoryboardShotPlan } from '../_lib/storyboard-shot-plan';
import { shotTime } from '@/lib/storyboard-timing';
import { shotNumber } from './StoryboardTiming.client';
import { StoryboardDialogue, type DialogueProps } from './StoryboardDialogue.client';
import s from './storyboard-desk.module.css';

export function StoryboardShotMap({ audio, plan, onChange, onClose, disabled }: {
  audio: DialogueProps; plan: StoryboardShotPlan;
  onChange: (index: number, value: string) => void; onClose: () => void; disabled: boolean;
}) {
  const { index, script, copy } = audio;
  const shot = plan.shots[index];
  return <fieldset className={s.context} data-shot-context disabled={disabled}>
    <div className={s.heading}><strong>{copy.shotLabel} {shotNumber(index + 1)} · {shotTime(script.cuts, index)}</strong>
      <button type="button" className={s.inline} onClick={onClose} aria-label={copy.clearSelection}><X size={16}/></button>
    </div>
    <div className={s.contextDetails}>
      <label className={`${s.group} ${s.shotAction}`}>
        <strong>{copy.actionLabel}</strong>
        <textarea value={shot.direction ?? ''} rows={3} maxLength={150} aria-label={copy.actionLabel + ' · ' + (index + 1)}
          placeholder={copy.shotPlaceholder} onChange={e => onChange(index, e.currentTarget.value)} />
      </label>
      <StoryboardDialogue key={index} {...audio} />
    </div>
  </fieldset>;
}
