'use client';
import { MessageSquare, Pencil } from 'lucide-react';
import { shotTime } from '@/lib/storyboard-timing';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import type { StoryboardShot } from '../_lib/storyboard-shot-plan';
import { shotNumber } from './StoryboardTiming.client';
import s from './storyboard-draft.module.css';

type Props = {
  copy: StoryboardCopy;
  subject: string;
  shots: StoryboardShot[];
  cues: string[];
  cuts: number[];
  index: number;
  disabled: boolean;
  focused: boolean;
  portrait: boolean;
  onEdit: (i: number, withSound: boolean) => void;
};

const titles = {
  'Establishing context': 'draftOpen',
  'Subject setup': 'draftSetup',
  'Main action': 'draftAction',
  'Detail': 'draftDetail',
  'Secondary angle': 'draftSide',
  'Reaction': 'draftReaction',
  'Payoff': 'draftOutcome',
  'End frame': 'draftFinal',
} satisfies Record<StoryboardShot['title'], keyof StoryboardCopy>;

// Only a written direction can override the default shot. A draft can have
// a subject and an empty shot list before Milo suggests the individual cuts.
function summary(shot: StoryboardShot, copy: StoryboardCopy) {
  const text = shot.direction?.trim();
  if (!text) return { title: copy[titles[shot.title]], text: '' };
  const at = text.indexOf(' — ');
  if (at > 0 && at <= 42 && text.length > at + 3) {
    return { title: text.slice(0, at), text: text.slice(at + 3).trim() };
  }
  return { title: '', text };
}

export function StoryboardDraftStage({ copy, subject, shots, cues, cuts, index, disabled, focused, portrait, onEdit }: Props) {
  const planned = shots.map(shot => summary(shot, copy));
  const active = planned[index] ?? planned[0];
  const heading = copy.shotLabel + ' ' + shotNumber(index + 1);
  const description = active.text || subject.trim() || copy.shotPlaceholder;

  return <div className={s.layout} data-focused={focused}>
    <div className={s.script} data-draft-shot={index + 1}>
      <div className={s.meta}>
        <strong>{heading} / {shotNumber(shots.length)}</strong>
        <span>{shotTime(cuts, index)}</span>
      </div>
      <div className={s.read} tabIndex={0} role="group" aria-label={heading} key={index}>
        {active.title && <strong>{active.title}</strong>}
        <p dir="auto">{description}</p>
        {cues[index] && <button type="button" className={s.cue} disabled={disabled} onClick={() => onEdit(index, true)}>
          <MessageSquare size={15} aria-label={copy.dialogueSound}/><span dir="auto">{cues[index]}</span>
        </button>}
      </div>
      <button className={s.edit} type="button" disabled={disabled} onClick={() => onEdit(index, false)}>
        <Pencil size={14} aria-hidden/>{copy.editShot} {index + 1}
      </button>
    </div>
    {!focused && <div className={s.grid} data-draft-grid="" data-portrait={portrait}>
      {planned.map(({ title, text }, i) => <article key={i} data-editor-shot={i + 1} data-selected={i === index}>
        <button type="button" disabled={disabled} aria-pressed={i === index}
          title={shots[i].direction || title} aria-label={copy.shotLabel + ' ' + (i + 1) + ' · ' + (title || text)}
          onClick={() => onEdit(i, false)}>
          <b data-draft-number="">{shotNumber(i + 1)}</b>
          {cues[i] && <MessageSquare aria-label={copy.dialogueSound} size={13}/>}
          <span dir="auto">{title || text}</span>
        </button>
      </article>)}
    </div>}
  </div>;
}
