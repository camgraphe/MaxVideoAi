'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Clapperboard, Film, List, Pencil, Plus, Replace, Save } from 'lucide-react';
import type { StoryboardDestinationId, StoryboardVideoResolution } from '@/lib/storyboard-destinations';
import { isGridCount, type GridCount } from '@/lib/storyboard-grid';
import { storyboardOpeningCrop } from '@/lib/storyboard-opening';
import { scriptFields, scriptWithCues, type StoryboardScript } from '@/lib/storyboard-script';
import type { StoryboardContext } from '@/lib/prompt-assistance/storyboard';
import { useStoryboardGuestLogin } from '../_hooks/useStoryboardGuestDraft';
import type { useStoryboardBrief } from '../_hooks/useStoryboardBrief';
import type { useStoryboardReview } from '../_hooks/useStoryboardReview';
import type { useStoryboardScriptSave } from '../_hooks/useStoryboardScriptSave';
import { useStoryboardPlayback } from '../_hooks/useStoryboardPlayback';
import { useStoryboardUndo } from '../_hooks/useStoryboardUndo';
import { storyboardVideoCut } from '../_lib/storyboard-cut';
import type { StoryboardGeneratedImage } from '../_lib/storyboard-kling-first-frame-storage';
import type { StoryboardMiloOptions } from '../_lib/storyboard-milo';
import type { StoryboardTargetModel } from '../_lib/storyboard-prompt';
import type { ShotEdits, storyboardSnapshot } from '../_lib/storyboard-revision';
import { storyboardLineage } from '../_lib/storyboard-lineage';
import type { StoryboardOrientation, StoryboardTier, StoryboardLengthPresetId } from '../_lib/storyboard-templates';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import type { StoryboardRecentOutput } from '../_hooks/useStoryboardRecentOutputs';
import { StoryboardExport } from './StoryboardExport.client';
import { storyboardSampleSheet } from '@/lib/storyboard-sample-sheet';
import { StoryboardRates } from './StoryboardRates.client';
import { StoryboardTitle } from './StoryboardTitle.client';
import { StoryboardBuilderPanel, type StoryboardBuilderPanelProps } from './StoryboardBuilderPanel';
import type { DialogueProps } from './StoryboardDialogue.client';
import { StoryboardPanelEditor, type ShotSelection } from './StoryboardPanelEditor.client';
import { StoryboardPlanAssistant } from './StoryboardPlanAssistant.client';
import { StoryboardRecentRail } from './StoryboardRecentRail';
import { StoryboardShotMap } from './StoryboardShotMap';
import { StoryboardStage } from './StoryboardStage.client';
import { StoryboardVideoPrompt } from './StoryboardVideoPrompt.client';
import { StoryboardContinuationPreview, StoryboardSequenceNav, boardHeading } from './StoryboardSequence.client';
import { BoardDrawer, StoryboardDeskBar } from './StoryboardDeskBar.client';
import s from './storyboard-desk.module.css';

type Settings = { length: StoryboardLengthPresetId; orientation: StoryboardOrientation; tier: StoryboardTier;
  bundle: StoryboardTargetModel; destination: StoryboardDestinationId };
type Tab = 'scene' | 'shots' | 'video';
type StoryboardResultPanelProps = {
  draftKey: number;
  builder: StoryboardBuilderPanelProps;
  brief: ReturnType<typeof useStoryboardBrief>;
  onNewBoard: () => void;
  onRestoreConfiguration: (value: Settings) => void;
  scriptSave: ReturnType<typeof useStoryboardScriptSave>;
  script: StoryboardScript;
  activeRecentOutputId: string | null;
  review: ReturnType<typeof useStoryboardReview>;
  activeJobId: string | null;
  previous?: StoryboardRecentOutput;
  onContinue?: () => void;
  onCancelContinue: () => void;
  onLocate: (jobId: string) => void;
  onOlder?: () => void;
  historyError?: boolean;
  board: ReturnType<typeof storyboardSnapshot>;
  milo: StoryboardMiloOptions;
  layout: ReturnType<typeof storyboardSnapshot>['layout'];
  copy: StoryboardCopy;
  durationSec: number;
  editInstruction: string;
  editRate: ReturnType<typeof import('../_hooks/useStoryboardPricing').useStoryboardPricing>['editRate'];
  showRates: () => void;
  separateEditsPrice: (count: number) => string | null;
  retryPrice: () => void;
  frameCount: number;
  klingFirstFrame: StoryboardGeneratedImage | null;
  canSendOpening: boolean;
  orientation: StoryboardOrientation;
  onApplyEdit: (panels?: number[], cuts?: number[], edits?: ShotEdits, saved?: StoryboardScript) => void;
  onApplyExample: (count: GridCount, portrait: boolean, prompt: string, audio?: boolean, resolution?: StoryboardVideoResolution, rescue?: boolean) => boolean;
  onApplyToGenerator: (opening: boolean, openingOnly: boolean, videoPrompt: string, generateAudio?: boolean, resolution?: StoryboardVideoResolution) => Promise<boolean>;
  onDownload: () => void;
  onEditInstructionChange: (value: string) => void;
  onSave: () => void;
  onSelectRecentOutput: (output: StoryboardRecentOutput) => void;
  recentOutputs: StoryboardRecentOutput[];
  recentOutputsLoading: boolean;
  running: boolean;
  saveLabel: string;
  saving: boolean;
  selectedImage: StoryboardGeneratedImage | null;
  destination: StoryboardDestinationId;
  onDestinationChange: (value: StoryboardDestinationId) => void;
  example: ReturnType<typeof useStoryboardBrief>['example'];
  usingExample: boolean;
  onToggleExample: () => void;
  onShowExample: () => void;
  plan: import('../_lib/storyboard-shot-plan').StoryboardShotPlan;
  cuts: number[];
  onCutsChange: (value: number[]) => void;
  onDirectionChange: (index: number, value: string) => void;
};

export function StoryboardResultPanel(props: StoryboardResultPanelProps) {
  const identity = props.activeJobId ?? props.selectedImage?.url ?? 'draft/' + props.draftKey;
  // Changing versions closes transient writers, selections and playback. The account owns the drafts.
  return <StoryboardDesk key={identity} {...props}/>;
}

function StoryboardDesk(props: StoryboardResultPanelProps) {
  const { copy, selectedImage, builder, brief, activeJobId, running, review, script, milo, scriptSave, recentOutputs } = props;
  const [tab, setTab] = useState<Tab>(selectedImage ? 'video' : 'scene');
  const [drawer, showDrawer] = useState(false);
  const [exporting, showExport] = useState(false);
  const [focus, setFocus] = useState(false);
  const [dialogue, setDialogue] = useState(false);
  const [selection, select] = useState<ShotSelection>({ panels: [], whole: false, edits: {} });
  const panels = useRef<HTMLElement>(null);
  const count = isGridCount(props.frameCount) ? props.frameCount : 6;
  const player = useStoryboardPlayback(script.cuts);
  const { index } = player;
  const { submission, output } = builder;
  const portrait = props.orientation === 'portrait';
  const sample = !selectedImage && !props.previous && (props.usingExample || !props.draftKey) && brief.canPreview &&
    !Object.values(builder.references.assets).some(slots => slots.some(Boolean));
  const directions = selectedImage ? Array.from({ length: count }, (_, i) =>
    props.board.directions[i] || props.board.plannedFraming?.[i] || '') :
    sample && !props.usingExample ? props.example.directions : props.plan.shots.map(shot => shot.direction ?? '');
  const labels = directions.map((text, i) => {
    const label = text.split(' — ')[0].trim();
    if (sample && !text) return props.example.shots[i]?.label;
    if (label) return label;
    return copy.shotLabel + ' ' + (i + 1);
  });
  const fields = scriptFields(script);
  const board = selectedImage ? { ...props.board, ...fields } : {
    ...props.board, ...fields, frameCount: count, layout: props.layout, orientation: props.orientation,
    subject: sample && !props.usingExample ? props.example.subject : builder.prompt.subject, action: builder.prompt.action,
    durationSec: props.durationSec, directions, revision: undefined, sequence: undefined,
    plannedFraming: props.plan.shots.map(shot => shot.framing + '. ' + shot.actionBeat),
  };
  const scene: StoryboardContext = {
    ...(selectedImage ? { board: board.sequence?.number ?? 1 } : milo.scene),
    scene: board.subject.slice(0, 2200), action: board.action.slice(0, 2600),
    dialogue: (fields.soundByShot.some(Boolean) ? fields.soundByShot.map((value, i) => value && (i + 1) + '. ' + value)
      .filter(Boolean).join('\n') : fields.dialogue).slice(0, 3000),
    count, cuts: script.cuts, orientation: props.orientation, layout: board.layout,
  };
  const crop = activeJobId && props.onContinue && selectedImage && board.layout === 'visual' && !props.klingFirstFrame
    ? storyboardOpeningCrop(selectedImage, count, portrait) : undefined;
  const canUseOpeningOnly = Boolean(crop || props.canSendOpening && props.klingFirstFrame?.url && props.klingFirstFrame.url !== selectedImage?.url);
  const cut = storyboardVideoCut({ board, review: review.current, destination: props.destination, script,
    openingUrl: props.klingFirstFrame?.url, allowOpeningOnly: canUseOpeningOnly });
  useStoryboardGuestLogin(milo.owner, {
    ...brief.draft, length: output.lengthPresetId, orientation: output.storyboardOrientation, tier: output.storyboardTier,
    bundle: builder.target.targetModel, destination: props.destination, resolution: cut.resolution,
    prompt: cut.modified ? { base: cut.suggested, text: cut.prompt } : undefined,
  });
  const onAudio = (value: boolean) => selectedImage ? review.change({ generateAudio: value }) : brief.setGenerateAudio(value);
  function onCuts(cuts: number[]) {
    player.pause();
    if (selectedImage) review.change({ cuts }); else props.onCutsChange(cuts);
  }
  const destination = { copy, review, cut, canUseOpeningOnly, crop, opening: props.klingFirstFrame, onAudio, onDestination: props.onDestinationChange };
  const audio: DialogueProps = {
    onCuts, savedBoard: Boolean(props.onContinue),
    copy, scene, script, index, cut, direction: directions[index], onAudio,
    milo: selectedImage ? { ...milo, inputs: [{ ref: milo.boardRef, board: true }] } : milo,
    open: dialogue, onOpen: setDialogue, onCue(cue) {
      const { cues } = scriptWithCues(script, index, cue);
      if (selectedImage) review.change({ cues }); else brief.onCues(cues);
    },
  };
  const version = selectedImage ? activeJobId ?? 'image' : 'draft';
  const history = useStoryboardUndo(version, {
    draft: brief.draft, version: review.version, review: review.current ?? {}, instruction: props.editInstruction,
    edits: selection.edits, settings: {
      length: output.lengthPresetId, orientation: output.storyboardOrientation, tier: output.storyboardTier,
      bundle: builder.target.targetModel, destination: props.destination, resolution: cut.resolution,
    },
  }, restore => {
    if (!selectedImage) brief.restore(restore.draft);
    props.onRestoreConfiguration(restore.settings);
    props.onEditInstructionChange(restore.instruction);
    select(prior => ({ ...prior, edits: restore.edits }));
    review.replace(restore.review, restore.version);
    player.pause();
  }, running);

  function switchTab(next: Tab, scroll = false) {
    player.pause();
    if (next !== 'scene' && sample && !props.usingExample) props.onToggleExample();
    setTab(next);
    if (next === 'shots' && selectedImage && !selection.panels.length) select({ ...selection, panels: [index + 1] });
    if (scroll && window.matchMedia('(max-width: 880px)').matches) {
      requestAnimationFrame(() => panels.current?.querySelector('[role=tablist]')?.scrollIntoView({ block: 'start' }));
    }
  }
  function toggle(i: number) {
    const n = i + 1;
    select(prior => ({ ...prior, whole: false, panels: prior.panels.includes(n)
      ? prior.panels.filter(item => item !== n) : [...prior.panels, n].sort((a, b) => a - b) }));
    player.select(i);
  }
  function edit(i: number, withSound: boolean, add = false) {
    if (running) return;
    switchTab('shots', true);
    if (selectedImage && add) toggle(i);
    else {
      player.select(i);
      if (selectedImage) select(prior => ({ ...prior, panels: [i + 1], whole: false }));
    }
    setDialogue(withSound || Boolean(fields.soundByShot[i]));
    if (withSound) requestAnimationFrame(() => panels.current?.querySelector('[data-shot-dialogue]')?.scrollIntoView?.({ block: 'nearest' }));
  }
  const plan = <StoryboardPlanAssistant key={'plan-' + count} copy={copy} disabled={running} milo={milo} scene={scene} directions={directions}/>;
  const saveError = scriptSave.entry?.state === 'conflict' ? copy.saveConflict :
    scriptSave.entry?.state === 'error' ? copy.saveError : null;
  const notice = submission.error ?? saveError ?? submission.message;
  const title = selectedImage ? boardHeading(copy.boardLabel, board.durationSec, board.sequence) : sample
    ? props.example.title : props.previous ? copy.boardLabel + ' ' + scene.board : copy.storyTitle;

  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || document.querySelector('dialog[open]') ||
        (event.target as HTMLElement)?.closest?.('textarea,input,button,select,a,summary,[contenteditable=true]')) return;
      if (event.code === 'Space') { event.preventDefault(); player.toggle(); }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault(); player.select(index + (event.key === 'ArrowLeft' ? -1 : 1));
      }
    }
    window.addEventListener('keydown', keyboard);
    return () => window.removeEventListener('keydown', keyboard);
  }, [player, index]);
  const open = () => { player.pause(); showDrawer(true); };
  const openExport = () => {
    player.pause();
    if (sample && !props.usingExample) props.onToggleExample();
    showExport(true);
  };
  const exampleSheet = sample ? storyboardSampleSheet(count, portrait, props.example.rescue).src : undefined;
  const download = () => {
    if (!exampleSheet) return props.onDownload();
    const link = document.createElement('a');
    link.href = exampleSheet;
    link.download = (props.example.rescue ? 'High-Tide-rescue-' : 'High-Tide-') + count + (portrait ? '-portrait' : '-landscape') + '.webp';
    link.click();
  };
  const send = () => {
    if (selectedImage) return props.onApplyToGenerator(cut.attached, cut.firstOnly, cut.prompt, cut.generateAudio, cut.resolution);
    return sample && props.onApplyExample(count, portrait, cut.prompt, cut.generateAudio, cut.resolution, props.example.rescue);
  };
  function newBoard() {
    if (!selectedImage && !sample && !milo.inputs.length && (builder.prompt.subject || builder.prompt.action || brief.directions.some(Boolean))
      && !window.confirm(copy.newDraftConfirm)) return;
    props.onNewBoard();
  }
  const tabs = { scene: [Clapperboard, copy.subjectStepTitle], shots: [List, copy.shotsTab], video: [Film, copy.videoTab] } as const;
  const quantity = selectedImage && (!props.onContinue || selection.whole) ? 0 : selection.panels.length || 1;
  const { priceLabel: editPriceLabel, unavailable: editUnavailable, pricing } = props.editRate(quantity);
  const shotPanel = selectedImage ?
    <StoryboardPanelEditor onVideo={() => switchTab('video', true)} image={selectedImage} board={board} audio={audio} selection={selection} onSelect={select} onToggle={toggle}
      allowSelection={Boolean(props.onContinue)} running={running} instruction={props.editInstruction} price={editPriceLabel}
      pricingReady={Boolean(pricing)} separatePrice={props.separateEditsPrice(selection.panels.length)}
      onInstruction={props.onEditInstructionChange} onApply={(panels, cuts, edits) => props.onApplyEdit(panels, cuts, edits, cut.savedScript)}/> :
    <StoryboardShotMap audio={audio} plan={props.plan} onSelect={player.select} onChange={props.onDirectionChange}
      onVideo={() => switchTab('video', true)} planner={plan} disabled={running}/>;

  return <main className={s.app} data-storyboard-maker>
    <StoryboardDeskBar onExport={openExport} next={props.onContinue} history={history} copy={copy} locale={milo.locale} blocked={running}
      script={cut.savedScript} save={selectedImage && props.onContinue ? scriptSave : undefined}
      guest={!milo.owner} onSignIn={milo.onSignIn} open={open} create={newBoard}/>
    <div className={s.surface}>
      <StoryboardStage key={count + props.orientation} copy={copy} count={count} portrait={portrait} player={player} script={script}
        disabled={running} timingLinked={cut.timingLinked} onDrag={history.onDrag}
        onCuts={onCuts}
        output={selectedImage} example={sample ? props.example : undefined} annotated={board.layout === 'annotated'}
        directions={directions} labels={labels} editing={selectedImage && tab === 'shots' && !selection.whole ? selection.panels : undefined}
        inspect={(i, add) => edit(i, false, add || Boolean(selectedImage && tab === 'shots'))}
        edit={edit} onDownload={download} focused={focus} setFocused={setFocus}
        onVideo={() => switchTab('video', true)}
        title={<StoryboardTitle copy={copy} title={title} sample={sample} name={script.name} open={open}
          onName={running || (selectedImage && !props.onContinue) || (sample && !props.usingExample) ? undefined
            : name => selectedImage ? review.change({ name }) : brief.setName(name)} />}
        notice={notice && <p className={s.notice} role={submission.error || saveError ? 'alert' : 'status'}>{notice}</p>}/>
      <aside className={s.inspector} ref={panels} aria-label={copy.title}>
        <div className={s.tabs} role="tablist" aria-label={copy.title}>
          {(Object.keys(tabs) as Tab[]).map(id => {
            const [Icon, label] = tabs[id];
            return <button key={id} type="button" role="tab" id={'tool-' + id} aria-selected={tab === id}
              tabIndex={tab === id ? 0 : -1} aria-controls="storyboard-inspector" onClick={() => switchTab(id, true)}
              onKeyDown={event => {
                const keys = Object.keys(tabs) as Tab[];
                const i = keys.indexOf(id);
                const next = event.key === 'Home' ? keys[0] : event.key === 'End' ? keys.at(-1) :
                  event.key === 'ArrowLeft' ? keys[(i + keys.length - 1) % keys.length] :
                  event.key === 'ArrowRight' ? keys[(i + 1) % keys.length] : null;
                if (!next) return;
                event.preventDefault();
                switchTab(next, true);
                document.getElementById('tool-' + next)?.focus({ preventScroll: true });
              }}>
              <Icon size={18}/>{label}
            </button>;
          })}
        </div>
        {!builder.overCapacity && <StoryboardRates copy={copy} scriptView={tab === 'video'} bundle={builder.target.targetModel === 'kling'}
          boardPrice={selectedImage ? undefined : submission.priceUnavailable ? '—' : submission.activePrice}
          quantity={quantity} count={count} editRate={props.editRate} showRates={props.showRates}
          editPrice={!selectedImage && submission.priceUnavailable ? '—' : editPriceLabel}
          unavailable={editUnavailable || (!selectedImage && submission.priceUnavailable)} onRetry={props.retryPrice}/>}
        <section id="storyboard-inspector" className={s.content} role="tabpanel" aria-labelledby={'tool-' + tab}>
          {tab === 'scene' && (selectedImage ? <div className={s.form}>
            <div className={s.scroller}>
              <h2>{title}</h2>
              {board.subject && <p>{board.subject}</p>}
              <button type="button" className={s.outline} disabled={running} onClick={() => edit(index, false)}>
                <Pencil size={16} />{copy.editShots}
              </button>
              {props.onContinue && <button className={s.outline} type="button" disabled={running} onClick={props.onContinue}>
                <Plus size={16}/>{copy.nextBoard}
              </button>}
              <StoryboardSequenceNav copy={copy} sequence={board.sequence} currentJobId={activeJobId} disabled={running}
                boards={storyboardLineage(activeJobId, board, selectedImage, recentOutputs, review.reviewedCuts)}
                outputs={recentOutputs} onLocate={props.onLocate}/>
              <div className={s.actions}>
                <button className={s.inline} type="button" disabled={props.saving} onClick={props.onSave}>
                  <Save size={16}/> {props.saving ? copy.saving : props.saveLabel}
                </button>
                <button className={s.inline} type="button" onClick={props.onShowExample} disabled={running}>{copy.sceneDraft}</button>
              </div>
            </div>
            <div className={s.footer}><button type="button" className={s.primary} onClick={() => switchTab('video')}>
              {copy.openPrompt}<ArrowRight size={17}/>
            </button></div>
          </div> : <StoryboardBuilderPanel {...builder} planner={plan} script={cut.savedScript}
            preface={props.previous ? <StoryboardContinuationPreview copy={copy} previous={props.previous} duration={props.durationSec}
              running={running} onBack={props.onCancelContinue}/> : sample && !props.usingExample ?
              <button type="button" className={s.inline} onClick={props.onToggleExample}>{copy.useBrief}<ArrowRight size={16}/></button> :
              sample && count === 6 ? <button type="button" className={s.exampleSwitch} aria-pressed={props.example.rescue}
                onClick={() => { player.pause(); player.select(2); brief.toggleRescue(); }}>
                <Replace size={16}/>{props.example.rescue ? copy.restoreExample : copy.tryRetouch}
              </button> : null}/>)}
          {tab === 'shots' && shotPanel}
          {tab === 'video' && <StoryboardVideoPrompt destination={destination} milo={milo} board={board}
            index={index} disabled={running} hasBoard={Boolean(selectedImage)} hasSample={sample} onExport={openExport}
            onDialogue={!selectedImage || props.onContinue ? () => edit(index, true) : undefined}
            onScene={() => switchTab('scene', true)}/>}
        </section>
      </aside>
    </div>
    {exporting && <StoryboardExport destination={destination} title={script.name?.trim() || title} portrait={portrait}
      onClose={() => showExport(false)} onScene={() => { showExport(false); switchTab('scene', true); }}
      onPrompt={() => { showExport(false); switchTab('video', true); }}
      pendingChanges={Boolean(selectedImage && (props.editInstruction.trim() || (!selection.whole && selection.panels.some(n => selection.edits[n]?.trim()))))}
      image={selectedImage?.url} sample={exampleSheet} onDownload={download} onSend={send}
      save={selectedImage && props.onContinue ? scriptSave : undefined}
      boardPrice={submission.priceUnavailable || submission.activePrice === '...' ? undefined : submission.activePrice}/>}
    {drawer && <BoardDrawer copy={copy} onClose={() => showDrawer(false)}>
      <div className={s.actions}>
        {!props.previous && <button type="button" className={s.outline} onClick={() => {
          showDrawer(false);
          if (selectedImage) props.onShowExample();
          if (!selectedImage || !props.usingExample) props.onToggleExample();
          switchTab('scene');
        }}>{!selectedImage && props.usingExample ? copy.undoBrief : copy.viewDemo}</button>}
        {selectedImage && <button type="button" className={s.outline} onClick={newBoard}>{copy.newBoard}</button>}
        {selectedImage && <button type="button" onClick={props.onShowExample} className={s.inline}>{copy.sceneDraft}</button>}
        {props.onContinue && <button type="button" className={s.smallPrimary} onClick={props.onContinue}>{copy.nextBoard}</button>}
      </div>
      {milo.owner ? <StoryboardRecentRail locale={milo.locale} nameFor={review.nameFor} activeOutputId={props.activeRecentOutputId} copy={copy} loading={props.recentOutputsLoading}
        outputs={recentOutputs} onSelect={output => { showDrawer(false); if (!running) props.onSelectRecentOutput(output); }} /> :
        <button type="button" className={s.inline} onClick={() => { showDrawer(false); milo.onSignIn(); }}>{copy.authSecondary}</button>}
      {props.onOlder && <button type="button" className={s.inline} onClick={props.onOlder}
        disabled={running || props.recentOutputsLoading}>{copy.loadOlder}</button>}
      {props.historyError && <p role="status">{copy.previousMissing}</p>}
    </BoardDrawer>}
  </main>;
}
