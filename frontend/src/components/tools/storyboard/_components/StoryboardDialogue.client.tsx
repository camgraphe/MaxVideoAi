'use client';
import { ChevronDown, MessageSquare, Minus, Plus, RotateCcw } from 'lucide-react';
import { changeStoryboardCut, shotTime } from '@/lib/storyboard-timing';
import { EMPTY_CUE, type StoryboardCue, type StoryboardScript } from '@/lib/storyboard-script';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import type { StoryboardVideoCut } from '../_lib/storyboard-cut';
import s from './storyboard-desk.module.css';

export type DialogueProps = {
  copy: StoryboardCopy;
  script: StoryboardScript;
  index: number;
  cut: StoryboardVideoCut;
  onCue: (cue: StoryboardCue | null) => void;
  onAudio: (value: boolean) => void;
  open: boolean;
  onOpen: (open: boolean) => void;
  onCuts: (cuts: number[]) => void;
  savedBoard: boolean;
};

export function StoryboardDialogue({ copy, script, index, cut, onCue, onAudio, open, onOpen, onCuts, savedBoard }: DialogueProps) {
  const cue = script.cues?.[index] ?? EMPTY_CUE;
  const inherited = script.inherited?.[index];
  const { cuts } = script;
  const duration = Math.round((cuts[index + 1] - cuts[index]) * 10) / 10;
  // The final shot borrows time from its predecessor. All others move their outgoing cut.
  const final = index === cuts.length - 2;
  const edge = final ? index : index + 1;
  const resize = (delta: number) => changeStoryboardCut(cuts, edge, cuts[edge] + (final ? -delta : delta));
  const warning = cue.line.trim() && (cue.line.trim().split(/\s+/).length > Math.ceil(duration * 3.2) || cue.line.length > duration * 21);
  const update = (patch: Partial<StoryboardCue>) => onCue({ ...cue, ...patch });
  const clean = (text: string) => text.replace(/[\n\r\u0000]+/g, ' ');
  const toggle = (button: HTMLButtonElement) => {
    onOpen(!open);
    // Keep the new fields above Milo's message box without moving the page.
    requestAnimationFrame(() => {
      const area = button.closest('[data-assistance-transcript]');
      const section = button.closest(open ? '[data-shot-context]' : '[data-shot-dialogue]');
      if (!area || !section) return;
      const frame = area.getBoundingClientRect();
      const bounds = section.getBoundingClientRect();
      const offset = bounds.top - frame.top - 4;
      if (offset < 0 || bounds.bottom > frame.bottom) area.scrollTop += offset;
    });
  };
  return <section className={s.dialogue} data-shot-dialogue={index + 1}>
    <button type="button" className={s.sectionToggle} aria-expanded={open} onClick={event => toggle(event.currentTarget)}>
      <MessageSquare size={17} />{copy.dialogueSound}<ChevronDown size={16} />
    </button>
    {open && <div className={s.group}>
      <div className={s.heading}>
        <span>{copy.shotLabel} {index + 1} · {shotTime(cuts, index)}</span>
        {cut.timingLinked && <div className={s.duration} role="group" aria-label={copy.shotDuration}>
          <button type="button" disabled={resize(-.1)[edge] === cuts[edge]} onClick={() => onCuts(resize(-.1))}
            title={copy.lessTime} aria-label={copy.lessTime}><Minus size={15}/></button>
          <output>{duration} s</output>
          <button type="button" disabled={resize(.1)[edge] === cuts[edge]} onClick={() => onCuts(resize(.1))}
            title={copy.moreTime} aria-label={copy.moreTime}><Plus size={15}/></button>
        </div>}
      </div>
      {!cut.timingLinked && <p className={s.warning}>{copy.manualWarning}</p>}
      {savedBoard && <p className={s.help}>{copy.voiceHelp}</p>}
      {inherited && <div className={s.help}>
        {script.cues?.[index] ? <button type="button" className={s.inline} onClick={() => onCue(null)}>
          <RotateCcw size={14}/>{copy.restoreLine}
        </button> : <p>{copy.fromScene} · {inherited}</p>}
      </div>}
      <fieldset disabled={cue.silent} className={s.group}>
        <label className={s.row}><span>{copy.speaker}</span>
          <input type="text" maxLength={60} value={cue.speaker} placeholder={copy.speakerHint}
            onChange={event => update({ speaker: clean(event.currentTarget.value) })}/>
        </label>
        <label className={s.row}><span>{copy.dialogueLabel}</span>
          <textarea rows={2} placeholder={copy.speechHint} value={cue.line} maxLength={240}
            onChange={event => update({ line: clean(event.currentTarget.value) })} />
        </label>
        {warning && <p className={s.help}>{copy.lineLong}</p>}
        <label className={s.row}><span>{copy.sound}</span>
          <input type="text" maxLength={150} value={cue.sound} placeholder={copy.soundHint}
            onChange={event => update({ sound: clean(event.currentTarget.value) })} />
        </label>
      </fieldset>
      <label className={s.check}><input type="checkbox" checked={cue.silent}
        onChange={event => update({ silent: event.currentTarget.checked })} />{copy.silence}</label>
      {cut.nativeSound ? <p className={s.help}>{copy.nativeWave}</p> :
        <label className={s.check}><input type="checkbox" checked={Boolean(cut.generateAudio)}
          onChange={event => onAudio(event.currentTarget.checked)}/>{copy.generateAudio}</label>}
      {!cut.nativeSound && !cut.generateAudio && cut.includesSound && !cue.silent && <p className={s.help}>{copy.audioMuted}</p>}
    </div>}
  </section>;
}
