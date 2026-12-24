/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, type CSSProperties, type ReactNode } from 'react';
import { CheckCircle2, ChevronsLeftRight, Download, Expand, FileImage, LayoutGrid, Maximize2, MessageSquare, Pencil, RectangleHorizontal } from 'lucide-react';
import { storyboardSampleSheet } from '@/lib/storyboard-sample-sheet';
import type { StoryboardExample } from '@/lib/storyboard-example';
import { storyboardGrid, visualBoardSize, type GridCount } from '@/lib/storyboard-grid';
import { scriptAudio, type StoryboardScript } from '@/lib/storyboard-script';
import type { BoardPlayer } from '../_hooks/useStoryboardPlayback';
import type { StoryboardHistory } from '../_hooks/useStoryboardUndo';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import type { StoryboardGeneratedImage } from '../_lib/storyboard-kling-first-frame-storage';
import { StoryboardFrame, VisualBoardViewer } from './StoryboardViewer.client';
import { StoryboardTiming, StoryboardTransport, shotNumber } from './StoryboardTiming.client';
import s from './storyboard-stage.module.css';

type Props = {
  copy: StoryboardCopy; title: ReactNode; count: GridCount;
  portrait: boolean; player: BoardPlayer; script: StoryboardScript; onCuts: (cuts: number[]) => void;
  disabled: boolean; timingLinked: boolean; onDrag: StoryboardHistory['onDrag'];
  output: StoryboardGeneratedImage | null;
  example?: StoryboardExample; annotated: boolean; directions: string[];
  labels: string[];
  editing?: number[];
  edit: (i: number, withSound: boolean) => void;
  inspect: (i: number, multiple: boolean) => void;
  onDownload: () => void;
  focused: boolean; setFocused: (value: boolean) => void;
  notice?: ReactNode; onVideo: () => void; settings?: ReactNode; rail?: ReactNode; empty?: ReactNode;
};

export function StoryboardStage({ copy, title, count, portrait, player, script, onCuts, disabled, timingLinked, onDrag,
  output, example, annotated, directions, labels, editing, edit, inspect, onDownload, focused, setFocused, notice, onVideo, settings, rail, empty }: Props) {
  const { cuts } = script;
  const [dialog, show] = useState(false);
  const [fullSheet, setSheet] = useState(annotated && Boolean(output));
  const controls = { copy, player, cuts, onChange: onCuts, onDrag, disabled: disabled || !timingLinked };
  const cues = scriptAudio(script);
  const grid = storyboardGrid(count, portrait);
  const size = visualBoardSize(count, portrait, 1536);
  const original = output?.width && output.height ? output.width / output.height : size.width / size.height;
  const sheet = output?.url ?? (example ? storyboardSampleSheet(count, portrait, example.rescue, example.part).src : null);
  const aspect = sheet ? original * grid.rows / grid.columns : portrait ? 9 / 16 : 16 / 9;
  const selected = player.index;
  const viewer = { copy, start: selected, durationSec: player.end, cuts, play: false, onClose: () => show(false) };
  const columns = count / 2;
  const shot = (i: number) => {
    const active = selected === i;
    const label = labels[i] || copy.shotLabel;
    const asset = example?.shots[i];
    const chosen = editing ? editing.includes(i + 1) : active;
    return <article className={s.card} key={i} data-active={active} data-selected={chosen} data-revised={Boolean(example?.rescue && (i === 2 || i === 4))} data-editor-shot={i + 1}>
      <button type="button" className={s.picture} aria-pressed={chosen}
        aria-label={`${copy.shotLabel} ${i + 1} · ${label}`} disabled={disabled}
        onClick={event => inspect(i, event.shiftKey || event.metaKey || event.ctrlKey)}>
        {sheet ? <StoryboardFrame src={sheet} count={count} portrait={portrait} index={i} label={asset?.beat || label}/> :
            <span className={s.empty}>{directions[i] || <span className={s.emptyNumber}>{shotNumber(i + 1)}</span>}</span>}
      </button>
      <button type="button" data-edit={i + 1} className={s.label} onClick={() => edit(i, false)} disabled={disabled}
        title={directions[i] || copy.editShot} aria-label={`${copy.editShot} ${i + 1}`}>
        <b>{shotNumber(i + 1)}</b><span>{label}</span>
        {cues[i] && <MessageSquare className={s.bubble} size={15} aria-label={copy.dialogueSound}/>}
        {editing && chosen && <CheckCircle2 size={15} className={s.bubble} aria-hidden />}
        <Pencil size={14} aria-hidden />
      </button>
    </article>;
  };
  const canEnlarge = Boolean(output || example);
  return <section className={s.stage} id="storyboard-render" aria-label={copy.previewTitle}>
    <div className={s.top}>
      <div className={s.title}>{title}</div>
      <div className={s.toolbar}>
        {sheet && <button title={copy.download} type="button" aria-label={copy.download} onClick={onDownload}><Download size={18}/></button>}
        {sheet && <button type="button" title={copy.showBoard} aria-label={copy.showBoard} aria-pressed={fullSheet}
          onClick={() => { setSheet(true); setFocused(false); }}><FileImage size={18}/></button>}
        <button type="button" title={copy.gridMode} aria-label={copy.gridMode} aria-pressed={!fullSheet && !focused}
          onClick={() => { setSheet(false); setFocused(false); }}><LayoutGrid size={18}/></button>
        <button type="button" title={copy.focusMode} aria-label={copy.focusMode} aria-pressed={!fullSheet && focused}
          onClick={() => { setSheet(false); setFocused(true); }}><RectangleHorizontal size={20}/></button>
        {canEnlarge && <span className={s.spacer}/>}
        {canEnlarge && <button type="button" title={copy.expand} aria-label={copy.expand} onClick={() => { player.pause(); show(true); }}>
          {fullSheet ? <Expand size={18}/> : <Maximize2 size={17}/>}
        </button>}
      </div>
    </div>
    {rail}
    {notice}
    <div className={s.mat} data-sheet={Boolean(sheet)} data-count={count} data-portrait={portrait}
      style={{ '--columns': columns, '--ratio': aspect, '--span': columns * aspect / 2 } as CSSProperties}>
      {empty || (fullSheet && sheet ? <div className={s.sheet}>
        <img src={sheet} alt={copy.showBoard} width={output?.width ?? size.width} height={output?.height ?? size.height}/>
      </div> : focused ? <div className={s.focus}>
        {shot(selected)}
        <div className={s.action}>
          <span>{directions[selected]}</span>
          {cues[selected] && <button type="button" onClick={() => edit(selected, true)}><MessageSquare size={15}/> {cues[selected]}</button>}
        </div>
      </div> : <div className={s.grid}>{grid.cells.map((_, i) => shot(i))}</div>)}
    </div>
    <div className={s.bottom}>
      {settings}
      <StoryboardTransport {...controls} format={portrait ? '9:16' : '16:9'}/>
      <StoryboardTiming {...controls}/>
      {!timingLinked && <button className={s.warning} type="button" onClick={onVideo}><ChevronsLeftRight size={14}/> {copy.manualWarning}</button>}
    </div>
    {dialog && (fullSheet && sheet ? <SheetViewer src={sheet} copy={copy} onClose={viewer.onClose}/> :
      sheet && <VisualBoardViewer {...viewer} src={sheet} count={count} portrait={portrait} example={example} directions={directions} sheetAspect={original}/>)}
  </section>;
}

function SheetViewer({ src, copy, onClose }: { src: string; copy: StoryboardCopy; onClose: () => void }) {
  return <dialog className={s.viewer} ref={node => { if (node && !node.open) node.showModal(); }} onClose={onClose} aria-label={copy.showBoard}>
    <button type="button" onClick={event => event.currentTarget.closest('dialog')?.close()}>{copy.close}</button>
    <img alt={copy.showBoard} src={src}/>
  </dialog>;
}
