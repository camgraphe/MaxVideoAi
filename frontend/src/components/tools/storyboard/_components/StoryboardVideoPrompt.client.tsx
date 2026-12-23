'use client';

import { useRef, useState } from 'react';
import { ArrowRight, Check, Copy, MessageSquare, RotateCcw, TextCursorInput } from 'lucide-react';
import { STORYBOARD_SCRIPT_TEXT_LIMIT } from '@/lib/storyboard-script';
import { STORYBOARD_GENERATOR_PROMPT_MAX_CHARS as limit } from '@/lib/storyboard-generator-handoff';
import { StoryboardDestination, type DestinationProps } from './StoryboardDestination.client';
import { shotTime } from '@/lib/storyboard-timing';
import { StoryboardMiloWriter, MiloButton, useVideoMilo } from './StoryboardMiloWriter.client';
import { videoContext, type StoryboardMiloOptions } from '../_lib/storyboard-milo';
import type { storyboardSnapshot } from '../_lib/storyboard-revision';
import s from './storyboard-desk.module.css';

type Props = {
  destination: DestinationProps;
  milo: StoryboardMiloOptions;
  board: ReturnType<typeof storyboardSnapshot>;
  index: number;
  disabled: boolean;
  hasBoard: boolean;
  hasSample: boolean;
  onExport: () => void;
  onScene: () => void;
  onDialogue?: () => void;
};

export function StoryboardVideoPrompt({ destination, milo, board, index, disabled, hasBoard, hasSample,
  onExport, onScene, onDialogue }: Props) {
  const { copy, cut, review } = destination;
  const assistant = useVideoMilo();
  const input = useRef<HTMLTextAreaElement>(null);
  const [last, setLast] = useState<{ prompt: string; success: boolean } | null>(null);
  const { prompt, suggested, timingLinked, modified, variant, generateAudio, attached, target, firstOnly } = cut;
  const { cuts } = cut.savedScript;
  const status = last?.prompt === prompt ? last.success : undefined;
  const waiting = assistant.open && assistant.blocked;
  const blocked = waiting || !prompt.trim() || prompt.length > limit;
  const context = milo.owner ? videoContext(milo.owner, board, cuts, target, attached, milo, generateAudio, cut.resolution) : undefined;
  function change(text: string) {
    review.change({ prompts: { ...review.current?.prompts, [variant]: { base: suggested, text } } });
  }
  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt);
      setLast({ prompt, success: true });
    } catch {
      input.current?.select();
      setLast({ prompt, success: false });
    }
  }
  function focusShot() {
    const field = input.current;
    const start = prompt.indexOf('[' + shotTime(cuts, index));
    if (!field || start < 0) return;
    const end = prompt.indexOf('\n', start);
    field.focus();
    field.setSelectionRange(start, end === -1 ? prompt.length : end);
    field.scrollTop = Math.max(0, field.scrollHeight * start / prompt.length - field.clientHeight / 3);
  }
  const editor = <textarea data-assistance-draft ref={input} aria-label={copy.videoPrompt} rows={11} value={prompt}
    maxLength={STORYBOARD_SCRIPT_TEXT_LIMIT} onChange={event => change(event.currentTarget.value)} spellCheck={false} />;
  return <fieldset disabled={disabled} className={s.form}>
    <div className={s.scroller}>
      <StoryboardDestination {...destination} waiting={waiting}/>
      <div className={s.group}>
        <div className={s.heading}>
          <strong>{copy.videoPrompt}</strong>
          <button type="button" className={s.inline} disabled={waiting || !prompt.trim()} onClick={copyPrompt}>
            {status ? <Check size={15}/> : <Copy size={15}/>}<span aria-live="polite">{status ? copy.copied : copy.copyPrompt}</span>
          </button>
        </div>
        {timingLinked ? <div className={s.heading}><button className={s.currentLine} type="button" onClick={focusShot}>
          <TextCursorInput size={16}/> {copy.shotLabel} {index + 1} · {shotTime(cuts, index)}
        </button>
        {onDialogue && <button type="button" className={s.inline} onClick={onDialogue} title={copy.jumpDialogue} disabled={waiting}>
          <MessageSquare size={15}/>{copy.dialogueSound}
        </button>}</div> : <p className={s.warning}>{copy.manualWarning}</p>}
        {context && assistant.open
          ? <StoryboardMiloWriter copy={copy} context={context} expectedImages={!hasBoard ? 0 : attached && !firstOnly ? 2 : 1}
              disabled={false} locale={milo.locale} draft={prompt} onBlock={assistant.setBlocked} onChange={change}>{editor}</StoryboardMiloWriter>
          : editor}
        {status === false && <p role="status" className={s.help}>{copy.copyManually}</p>}
        <div className={s.heading}>
          <small>{prompt.length} / {limit}</small>
          {modified && <button className={s.inline} type="button" onClick={() => change(suggested)}>
            <RotateCcw size={14}/>{copy.resetVideoPrompt}
          </button>}
        </div>
        {prompt.length > limit && <p role="alert" className={s.warning}>{copy.promptTooLong}</p>}
        {!modified && suggested.includes('…') && <p className={s.help}>{copy.shortenedPrompt}</p>}
        {!assistant.open && <MiloButton label={copy.askMilo} onClick={() => context ? assistant.setOpen(true) : milo.onSignIn()}/>}
        <p className={s.help}>{modified && timingLinked ? copy.timingLinked : copy.promptHelp}</p>
        {Boolean(board.sequence?.startSec) && <p className={s.help}>{copy.localShots}</p>}
      </div>
    </div>
    <div className={s.footer}>
      <p className={s.help}>{hasBoard ? firstOnly ? copy.openingOnly : copy.sendHelp :
        hasSample ? copy.exportPublicHelp : copy.exportDraftHelp}</p>
      <button className={s.primary} type="button" disabled={Boolean((hasBoard || hasSample) && blocked)}
        onClick={hasBoard || hasSample ? onExport : onScene}>
        {hasBoard || hasSample ? copy.exportBoard : copy.nextStep}<ArrowRight size={17}/>
      </button>
    </div>
  </fieldset>;
}
