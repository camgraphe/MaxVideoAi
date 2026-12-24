/* eslint-disable @next/next/no-img-element */
'use client';

import { StoryboardDraftStage } from './StoryboardDraftStage.client';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Check, ChevronsLeftRight, Download, Expand, FileImage, LayoutGrid, Maximize2, MessageSquare, Pause, Pencil, Play, Plus, RectangleHorizontal, RectangleVertical } from 'lucide-react';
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
  subject: string;
  editing: number[];
  allowMultiple: boolean; onMilo: () => void;
  edit: (i: number, withSound: boolean) => void;
  inspect: (i: number, multiple: boolean) => void;
  onDownload: () => void;
  focused: boolean; setFocused: (value: boolean) => void;
  notice?: ReactNode; onVideo: () => void; settings?: ReactNode; rail?: ReactNode; empty: boolean;
};

export function StoryboardStage({ copy, title, count, portrait, player, script, onCuts, disabled, timingLinked, onDrag,
  output, example, annotated, directions, labels, subject, allowMultiple, onMilo, editing, edit, inspect, onDownload, focused, setFocused, notice, onVideo, settings, rail, empty }: Props) {
  const { cuts } = script;
  const [dialog, show] = useState(false);
  const [fullSheet, setSheet] = useState(annotated && Boolean(output));
  const controls = { copy, player, cuts, onChange: onCuts, onDrag, disabled: disabled || !timingLinked };
  const cues = scriptAudio(script);
  const size = visualBoardSize(count, portrait, 1536);
  const original = output?.width && output.height ? output.width / output.height : size.width / size.height;
  const grid = storyboardGrid(count, portrait, original);
  const sheet = output?.url ?? (example ? storyboardSampleSheet(count, portrait, example.rescue, example.part).src : null);
  const aspect = sheet ? original * grid.rows / grid.columns : portrait ? 9 / 16 : 16 / 9;
  const selected = player.index;
  const viewer = { copy, start: selected, durationSec: player.end, cuts, play: false, onClose: () => show(false) };
  const { columns, rows } = grid;
  const monitorLabel = labels[selected] || copy.livePreview;
  const summary = copy.sheetSummary.replace('{count}', String(count));
  const gridStyle = { '--columns': columns, '--rows': rows, '--ratio': aspect, '--span': columns * aspect / rows } as CSSProperties;
  const frame = (i: number, label: string) => sheet && <StoryboardFrame src={sheet} count={count} portrait={portrait}
    index={i} sheetAspect={original} label={label} />;
  const shot = (i: number) => {
    const active = selected === i;
    const label = labels[i] || copy.shotLabel;
    const asset = example?.shots[i];
    const chosen = editing.includes(i + 1);
    const toggleLabel = (chosen ? copy.removeFromEdit : copy.addToEdit).replace('{shot}', String(i + 1));
    return <article className={s.card} key={i} data-active={active} data-selected={chosen} data-revised={Boolean(example?.rescue && (i === 2 || i === 4))} data-editor-shot={i + 1}>
      <button type="button" className={s.picture} aria-pressed={chosen} aria-current={active ? 'step' : undefined}
        aria-label={`${copy.shotLabel} ${i + 1} · ${label}`} disabled={disabled}
        onClick={event => inspect(i, event.shiftKey || event.metaKey || event.ctrlKey)}>
        {frame(i, asset?.beat || label)}
      </button>
      <div className={s.caption}>
        <button type="button" className={s.label} onClick={() => inspect(i, false)} disabled={disabled}
          aria-pressed={chosen} title={directions[i] || label} aria-label={`${copy.miloAsk} · ${copy.shotLabel} ${i + 1}`}>
          <b>{shotNumber(i + 1)}</b><span>{label}</span>
          {cues[i] && <MessageSquare className={s.bubble} size={15} aria-label={copy.dialogueSound}/>}
        </button>
        <button type="button" data-edit={i + 1} onClick={() => edit(i, false)} disabled={disabled}
          title={copy.editShot} aria-label={`${copy.editShot} ${i + 1}`}><Pencil size={14} aria-hidden/></button>
      </div>
      {allowMultiple && editing.length > 0 && !focused &&
        <button type="button" className={s.include} disabled={disabled} aria-pressed={chosen}
          aria-label={toggleLabel} title={toggleLabel} onClick={() => inspect(i, true)}>
          {chosen ? <Check size={15}/> : <Plus size={15}/>}
        </button>}
    </article>;
  };
  const canEnlarge = Boolean(output || example);
  const cards = <div className={s.grid}>{grid.cells.map((_, i) => shot(i))}</div>;
  // The monitor follows the playhead. The right-hand sheet stays in reading
  // order and contains the only selectable set of shots.
  const paired = Boolean(sheet) && (portrait || rows > 2);
  const layout = paired ? <div className={s.pair}>
    <button className={s.monitor} type="button" onClick={player.toggle} disabled={disabled}
      aria-label={`${player.playing ? copy.pause : copy.play} · ${copy.livePreview} ${portrait ? '9:16' : '16:9'}`}
      data-shot-monitor={selected + 1}>
      <span className={s.picture} aria-hidden>{frame(selected, '')}</span>
      <span className={s.monitorCaption}>
        {player.playing ? <Pause size={13} fill="currentColor"/> : <Play size={13} fill="currentColor"/>}
        <span title={monitorLabel}>{monitorLabel}</span> <small>{shotNumber(selected + 1)} / {shotNumber(count)}</small>
      </span>
    </button>
    {cards}
  </div> : cards;
  return <section className={s.stage} id="storyboard-render" data-paired-editor={paired} data-planning={!sheet} aria-label={copy.previewTitle}>
    <div className={s.top}>
      <div className={s.title}>{title}</div>
      <div className={s.toolbar}>
        {sheet && <button title={copy.download} type="button" aria-label={copy.download} onClick={onDownload}><Download size={18}/></button>}
        {sheet ? <button type="button" className={s.sheetButton} title={copy.showBoard + ' · ' + copy.sheetHelp}
          aria-label={copy.showBoard} aria-pressed={fullSheet} onClick={() => { setSheet(true); setFocused(false); }}>
          <FileImage size={17}/><span>{summary}</span>
        </button> : null}
        {!empty && <>
          <button type="button" title={copy.gridMode} aria-label={copy.gridMode} aria-pressed={!fullSheet && !focused}
            onClick={() => { setSheet(false); setFocused(false); }}><LayoutGrid size={18}/></button>
          <button type="button" title={copy.focusMode} aria-label={copy.focusMode} aria-pressed={!fullSheet && focused}
            onClick={() => { setSheet(false); setFocused(true); }}>{portrait ? <RectangleVertical size={19}/> : <RectangleHorizontal size={20}/>}</button>
        </>}
        {canEnlarge && <span className={s.spacer}/>}
        {canEnlarge && <button type="button" title={copy.expand} aria-label={copy.expand} onClick={() => { player.pause(); show(true); }}>
          {fullSheet ? <Expand size={18}/> : <Maximize2 size={17}/>}
        </button>}
      </div>
    </div>
    <div className={s.canvas}>
      {rail}
      {notice}
      <div className={s.mat} data-sheet={Boolean(sheet)} data-count={count} data-portrait={portrait} data-paired={paired}
        style={gridStyle}>
        {!sheet ? <StoryboardDraftStage copy={copy} subject={subject} directions={directions} cues={cues}
          cuts={cuts} index={selected} disabled={disabled} portrait={portrait} focused={!empty && focused}
          empty={empty} selected={editing} onMilo={onMilo} onSelect={i => inspect(i, false)}/>
        : fullSheet ? <div className={s.sheet}>
          <img src={sheet} alt={copy.showBoard} width={output?.width ?? size.width} height={output?.height ?? size.height}/>
        </div> : focused ? <div className={s.focus}>
          {shot(selected)}
          <div className={s.action}>
            <span>{directions[selected]}</span>
            {cues[selected] && <button type="button" onClick={() => edit(selected, true)}><MessageSquare size={15}/> {cues[selected]}</button>}
          </div>
        </div> : layout}
      </div>
    </div>
    <div className={s.bottom}>
      {settings}
      <StoryboardTransport {...controls} format={portrait ? '9:16' : '16:9'}/>
      <StoryboardTiming {...controls} selected={editing} onSelect={i => inspect(i, false)}/>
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
