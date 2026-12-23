'use client';
import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import type { StoryboardShotPlan } from '../_lib/storyboard-shot-plan';
import { shotTime } from '@/lib/storyboard-timing';
import { shotNumber } from './StoryboardTiming.client';
import { StoryboardDialogue, type DialogueProps } from './StoryboardDialogue.client';
import s from './storyboard-desk.module.css';

export function StoryboardShotMap({ audio, plan, onSelect, onChange, onVideo, planner, disabled }: {
  audio: DialogueProps; plan: StoryboardShotPlan; onSelect: (index: number) => void;
  onChange: (index: number, value: string) => void; onVideo: () => void; planner: ReactNode; disabled: boolean;
}) {
  const { index, script, copy } = audio;
  const shot = plan.shots[index];
  return <fieldset className={s.form} disabled={disabled}>
    <div className={s.scroller}>
      <div role="group" aria-label={copy.shotsTab} className={s.numbers}>
        {plan.shots.map((item, i) => <button key={item.id} type="button" aria-label={copy.shotLabel + ' ' + (i + 1)}
          aria-pressed={i === index} onClick={() => onSelect(i)}>{shotNumber(i + 1)}</button>)}
      </div>
      <div className={s.heading}><h2>{copy.shotLabel} {shotNumber(index + 1)}</h2><span>{shotTime(script.cuts, index)}</span></div>
      <label className={s.group}>
        <strong>{copy.actionLabel}</strong>
        <textarea value={shot.direction ?? ''} rows={3} maxLength={150} aria-label={copy.actionLabel + ' · ' + (index + 1)}
          placeholder={copy.shotPlaceholder} onChange={e => onChange(index, e.currentTarget.value)} />
      </label>
      {planner}
      <StoryboardDialogue key={index} {...audio} />
    </div>
    <div className={s.footer}><button type="button" className={s.primary} onClick={onVideo}>{copy.openPrompt}<ArrowRight size={17}/></button></div>
  </fieldset>;
}
