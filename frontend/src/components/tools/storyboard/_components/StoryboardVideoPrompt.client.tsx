'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Pencil, RotateCcw } from 'lucide-react';
import { STORYBOARD_SCRIPT_TEXT_LIMIT } from '@/lib/storyboard-script';
import { STORYBOARD_GENERATOR_PROMPT_MAX_CHARS as limit } from '@/lib/storyboard-generator-handoff';
import type { DestinationProps } from './StoryboardDestination.client';
import { StoryboardFilmPrompt } from './StoryboardFilmControls.client';
import type { StoryboardFilmPreview } from '../_lib/storyboard-film-preview';
import { StoryboardPromptCopy, type PromptCopyResult } from './StoryboardPromptCopy.client';
import { shotTime } from '@/lib/storyboard-timing';
import s from './storyboard-desk.module.css';
import v from './storyboard-scene.module.css';

export function changeVideoPrompt({ cut, review }: Pick<DestinationProps, 'cut' | 'review'>, text: string) {
  review.change({ latestPrompt: cut.variant,
    prompts: { ...review.current?.prompts, [cut.variant]: { base: cut.suggested, text } } });
}

/** Always show the current document inside the conversation. The collapsed
 * rows, copy action, manual editor and Create use the same string. */
export function StoryboardVideoPrompt({ destination, index, disabled, requestEdit, onShot, boardNumber, film }: {
  destination: DestinationProps; index: number; disabled: boolean; requestEdit: number;
  onShot: (i: number) => void; boardNumber: number; film?: StoryboardFilmPreview;
}) {
  const { copy, cut } = destination;
  const { prompt, suggested, timingLinked, modified } = cut;
  const { cuts } = cut.savedScript;
  const [editing, setEditing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const [last, setLast] = useState<PromptCopyResult>();
  // Both actions write to one clipboard. Only the most recent copy can
  // be current, even if neither prompt has changed.
  useEffect(() => {
    if (!last?.success) return;
    const timeout = window.setTimeout(() => setLast(undefined), 2500);
    return () => window.clearTimeout(timeout);
  }, [last]);
  const status = last?.prompt === prompt ? last.success : undefined;
  const scope = film?.prompt ? copy.boardPrompt.replace('{number}', String(boardNumber)) : undefined;
  const rows = prompt.split('\n').filter(line => /^\[\d+(?:\.\d)?–/.test(line));
  const formatted = timingLinked && rows.length === cuts.length - 1;
  useEffect(() => { if (requestEdit) setEditing(true); }, [requestEdit]);
  useEffect(() => {
    if (!editing) return;
    const field = input.current;
    if (!field) return;
    field.focus({ preventScroll: true });
    field.scrollIntoView?.({ block: 'nearest' });
    if (status === false) field.select();
    else {
      const start = field.value.indexOf('[' + shotTime(cuts, index));
      if (start < 0) return;
      field.setSelectionRange(start, start);
      field.scrollTop = Math.max(0, field.scrollHeight * start / field.value.length - field.clientHeight / 3);
    }
    // Move the cursor only when opening. Typing and playback retain selection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, requestEdit]);
  return <>
    {film?.prompt && <StoryboardFilmPrompt copy={copy} film={film} last={last} onResult={setLast}/>}
    <section className={v.prompt} data-timed-prompt aria-label={copy.videoPrompt}>
      <div className={s.heading}>
        <strong>{scope ?? `${copy.videoPrompt} · ${cuts.at(-1)} s`}</strong>
        <div className={s.actions}>
          <button type="button" className={s.inline} onClick={() => setEditing(!editing)}
            title={editing ? copy.close : copy.editPrompt} aria-label={editing ? copy.close : copy.editPrompt}>
            {editing ? <Check size={16}/> : <Pencil size={14}/>}
          </button>
          <StoryboardPromptCopy copy={copy} prompt={prompt} scope={scope} seconds={cuts.at(-1)}
            copied={Boolean(status)} onResult={result => {
              setLast(result);
              if (!result.success) {
                setEditing(true);
                input.current?.focus({ preventScroll: true });
                input.current?.select();
              }
            }}/>
        </div>
      </div>
      {editing ? <textarea data-assistance-draft ref={input} aria-label={copy.videoPrompt} rows={10} value={prompt}
        disabled={disabled} maxLength={STORYBOARD_SCRIPT_TEXT_LIMIT} onChange={event => changeVideoPrompt(destination, event.currentTarget.value)}
        spellCheck={false} /> : !formatted || expanded ? <p className={v.full}>{prompt}</p> :
        <ol className={v.lines}>{rows.map((line, i) => <li key={i}>
          <button type="button" aria-current={i === index ? 'step' : undefined}
            title={line} onClick={() => onShot(i)}>
            <time>{shotTime(cuts, i)}</time>
            <span>{line.replace(/^\[[^\]]+\]\s*(?:Shot \d+\.\s*)?/, '')}</span>
          </button>
        </li>)}</ol>}
      {status === false && <p role="status" className={s.help}>{copy.copyManually}</p>}
      <div className={s.heading}>
        {editing || !formatted ? <small>{prompt.length} / {limit}</small> :
          <button className={s.inline} type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}{expanded ? copy.hideDetails : scope ? copy.showBoardPrompt : copy.miloDetails}
          </button>}
        {modified && <button className={s.inline} type="button" disabled={disabled} onClick={() => changeVideoPrompt(destination, suggested)}>
          <RotateCcw size={14}/>{copy.resetVideoPrompt}
        </button>}
      </div>
      {!timingLinked && <p className={s.warning}>{copy.manualWarning}</p>}
      {prompt.length > limit && <p role="alert" className={s.warning}>{copy.promptTooLong}</p>}
      {!modified && suggested.includes('…') && <p className={s.help}>{copy.shortenedPrompt}</p>}
    </section>
  </>;
}
