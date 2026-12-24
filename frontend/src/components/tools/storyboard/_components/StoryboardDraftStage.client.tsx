'use client';
import { ChevronRight, MessageSquare, Sparkles } from 'lucide-react';
import { shotTime } from '@/lib/storyboard-timing';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import { shotNumber } from './StoryboardTiming.client';
import s from './storyboard-draft.module.css';

type Props = {
  copy: StoryboardCopy;
  subject: string;
  directions: string[];
  cues: string[];
  cuts: number[];
  index: number;
  selected: number[];
  disabled: boolean;
  focused: boolean;
  portrait: boolean;
  empty: boolean;
  onSelect: (index: number) => void;
  onMilo: () => void;
};

/** The first click and the first written line leave every cell in place.
 * Only actual directions belong here. Framing defaults are for rendering. */
export function StoryboardDraftStage({ copy, subject, directions, cues, cuts, index, selected,
  disabled, focused, portrait, empty, onSelect, onMilo }: Props) {
  const active = directions[index]?.trim();
  const targeted = selected.length === 1 && selected[0] === index + 1;
  const cue = cues[index];
  const heading = copy.shotLabel + ' ' + shotNumber(index + 1);
  const idea = !active && !cue ? subject.trim() : '';
  const description = active || idea;

  return <div className={s.layout} data-focused={focused} data-portrait={portrait}>
    {!focused && <div className={s.grid} data-draft-grid="" data-empty-shots={empty ? directions.length : undefined}>
      {directions.map((direction, i) => {
        const label = copy.shotLabel + ' ' + (i + 1);
        const chosen = selected.includes(i + 1);
        return <article key={i} data-editor-shot={i + 1} data-selected={chosen}>
          <button type="button" disabled={disabled} aria-pressed={chosen} data-written={Boolean(direction || cues[i])}
            aria-current={index === i && !empty && !selected.length ? 'step' : undefined}
            title={direction || label} aria-label={direction ? label + ' · ' + direction : label} onClick={() => onSelect(i)}>
            <b data-draft-number="">{shotNumber(i + 1)}</b>
            {cues[i] && <MessageSquare aria-label={copy.dialogueSound} size={14}/>}
            {direction && <span dir="auto">{direction}</span>}
          </button>
        </article>;
      })}
    </div>}
    <div className={s.read} data-draft-shot={index + 1} data-empty={!description && !cue}
      tabIndex={description || cue ? 0 : undefined} role="group" aria-label={heading} key={index}>
      {(description || cue || targeted) && <strong>{heading} · {shotTime(cuts, index)}{idea && ' · ' + copy.storyIdea}</strong>}
      {description && <span dir="auto">{description}</span>}
      {cue && <em dir="auto">{cue}</em>}
      {!description && !cue && <button type="button" className={s.start} disabled={disabled} onClick={onMilo}>
        <Sparkles size={15} aria-hidden/>{selected.length ? copy.miloShotBack : copy.emptyGuide}
        <ChevronRight size={14} aria-hidden/>
      </button>}
    </div>
  </div>;
}
