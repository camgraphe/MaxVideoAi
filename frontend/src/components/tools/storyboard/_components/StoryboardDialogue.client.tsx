'use client';
import { useState } from 'react';
import { ChevronDown, MessageSquare, Minus, Plus, RotateCcw } from 'lucide-react';
import type { StoryboardContext } from '@/lib/prompt-assistance/storyboard';
import { changeStoryboardCut, shotTime } from '@/lib/storyboard-timing';
import { EMPTY_CUE, type StoryboardCue, type StoryboardScript } from '@/lib/storyboard-script';
import { planningContext, type StoryboardMiloOptions } from '../_lib/storyboard-milo';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import type { StoryboardVideoCut } from '../_lib/storyboard-cut';
import { MiloButton, StoryboardMiloWriter } from './StoryboardMiloWriter.client';
import s from './storyboard-desk.module.css';

export type DialogueProps = {
  copy: StoryboardCopy;
  scene: StoryboardContext;
  milo: StoryboardMiloOptions;
  script: StoryboardScript;
  index: number;
  cut: StoryboardVideoCut;
  onCue: (cue: StoryboardCue | null) => void;
  onAudio: (value: boolean) => void;
  direction: string;
  open: boolean;
  onOpen: (open: boolean) => void;
  onCuts: (cuts: number[]) => void;
  savedBoard: boolean;
};

export function StoryboardDialogue({ copy, scene, milo, script, index, cut, onCue, onAudio, direction, open, onOpen, onCuts, savedBoard }: DialogueProps) {
  const cue = script.cues?.[index] ?? EMPTY_CUE;
  const inherited = script.inherited?.[index];
  const [writer, setWriter] = useState(false);
  const [busy, setBusy] = useState(false);
  const [proposal, propose] = useState<string>();
  const { cuts } = script;
  const duration = Math.round((cuts[index + 1] - cuts[index]) * 10) / 10;
  // The final shot borrows time from its predecessor. All others move their outgoing cut.
  const final = index === cuts.length - 2;
  const edge = final ? index : index + 1;
  const resize = (delta: number) => changeStoryboardCut(cuts, edge, cuts[edge] + (final ? -delta : delta));
  const warning = cue.line.trim() && (cue.line.trim().split(/\s+/).length > Math.ceil(duration * 3.2) || cue.line.length > duration * 21);
  const update = (patch: Partial<StoryboardCue>) => onCue({ ...cue, ...patch });
  const clean = (text: string) => text.replace(/[\n\r\u0000]+/g, ' ');
  const voice = { shot: index + 1, speaker: cue.speaker, sound: cue.sound, direction: direction.slice(0, 300) };
  const draft = proposal ?? cue.line;
  const context = writer && milo.owner ? planningContext(milo.owner, { ...scene, voice }, milo.config, milo.inputs) : null;
  return <section className={s.dialogue} data-shot-dialogue={index + 1}>
    <button type="button" className={s.sectionToggle} aria-expanded={open} onClick={() => onOpen(!open)}>
      <MessageSquare size={17} />{copy.dialogueSound}<ChevronDown size={16} />
    </button>
    {open && <div className={s.group}>
      <div className={s.heading}>
        <span>{copy.shotLabel} {index + 1} · {shotTime(cuts, index)}</span>
        {cut.timingLinked && <div className={s.duration} role="group" aria-label={copy.shotDuration}>
          <button type="button" disabled={busy || resize(-.1)[edge] === cuts[edge]} onClick={() => onCuts(resize(-.1))}
            title={copy.lessTime} aria-label={copy.lessTime}><Minus size={15}/></button>
          <output>{duration} s</output>
          <button type="button" disabled={busy || resize(.1)[edge] === cuts[edge]} onClick={() => onCuts(resize(.1))}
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
        {context
          ? <div className={s.group}>
              <StoryboardMiloWriter copy={copy} context={context} locale={milo.locale} disabled={false}
                expectedImages={milo.inputs.length} onBlock={setBusy} draft={draft} onChange={text => propose(clean(text))}>
                <textarea data-assistance-draft rows={2} maxLength={240} value={draft} aria-label={copy.miloLine}
                  onChange={event => propose(clean(event.currentTarget.value))} />
              </StoryboardMiloWriter>
              <div className={s.actions}>
                <button className={s.outline} type="button" onClick={() => setWriter(false)}>{copy.close}</button>
                <button className={s.smallPrimary} type="button" disabled={busy || !draft.trim() || draft.length > 240}
                  onClick={() => { update({ line: draft.trim() }); setWriter(false); propose(undefined); }}>{copy.applyLine}</button>
              </div>
            </div>
          : <MiloButton label={copy.askDialogue} onClick={() => { if (!milo.owner) milo.onSignIn(); else setWriter(true); }} />}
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
