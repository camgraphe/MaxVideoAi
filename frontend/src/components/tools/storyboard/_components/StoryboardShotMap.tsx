'use client';
import type { StoryboardShotPlan } from '../_lib/storyboard-shot-plan';
import type { DialogueProps } from './StoryboardDialogue.client';
import s from './storyboard-desk.module.css';

export function StoryboardShotMap({ audio, plan, onChange, disabled }: {
  audio: DialogueProps; plan: StoryboardShotPlan;
  onChange: (index: number, value: string) => void; disabled: boolean;
}) {
  const { index, copy } = audio;
  const shot = plan.shots[index];
  return <fieldset className={s.contextDetails} disabled={disabled}>
    <label className={`${s.group} ${s.shotAction}`}>
      <strong>{copy.actionLabel}</strong>
      <textarea value={shot.direction ?? ''} rows={3} maxLength={150} aria-label={copy.actionLabel + ' · ' + (index + 1)}
        placeholder={copy.shotPlaceholder} onChange={e => onChange(index, e.currentTarget.value)} />
    </label>
  </fieldset>;
}
