'use client';
import { useEffect, useRef, useState } from 'react';
import { Plus, Replace, Save } from 'lucide-react';
import { supportsStoryboardDuration, type StoryboardPreset, type StoryboardVideoResolution } from '@/lib/storyboard-destinations';
import { isGridCount, type GridCount } from '@/lib/storyboard-grid';
import { storyboardOpeningCrop } from '@/lib/storyboard-opening';
import { scriptFields, scriptWithCues, type StoryboardScript, type PlannedBoards } from '@/lib/storyboard-script';
import type { StoryboardContext } from '@/lib/prompt-assistance/storyboard';
import { useStoryboardGuestLogin } from '../_hooks/useStoryboardGuestDraft';
import type { useStoryboardBrief } from '../_hooks/useStoryboardBrief';
import type { useStoryboardReview } from '../_hooks/useStoryboardReview';
import type { useStoryboardScriptSave } from '../_hooks/useStoryboardScriptSave';
import { useStoryboardPlayback } from '../_hooks/useStoryboardPlayback';
import { useStoryboardUndo } from '../_hooks/useStoryboardUndo';
import { storyboardVideoCut } from '../_lib/storyboard-cut';
import type { StoryboardGeneratedImage } from '../_lib/storyboard-kling-first-frame-storage';
import { storyboardContinuity } from '../_lib/storyboard-continuity';
import type { StoryboardMiloOptions } from '../_lib/storyboard-milo';
import { retimeStoryboardCuts } from '@/lib/storyboard-timing';
import { StoryboardBoardCount, StoryboardSchedule } from './StoryboardFilmControls.client';
import { StoryboardSceneSettings } from './StoryboardSceneSettings.client';
import { selectedShotEdits, storyboardSnapshot, type StoryboardRetouch } from '../_lib/storyboard-revision';
import { buildStoryboardFilmPreview, sampleLineage } from '../_lib/storyboard-film-preview';
import { storyboardLineage } from '../_lib/storyboard-lineage';
import { storyboardImageDimensions, type StoryboardOrientation, type StoryboardTier, type StoryboardLengthPresetId } from '../_lib/storyboard-templates';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import type { StoryboardRecentOutput } from '../_hooks/useStoryboardRecentOutputs';
import { StoryboardExport } from './StoryboardExport.client';
import { storyboardSampleSheet } from '@/lib/storyboard-sample-sheet';
import { StoryboardRates } from './StoryboardRates.client';
import { StoryboardTitle } from './StoryboardTitle.client';
import { StoryboardBuilderPanel, type StoryboardBuilderPanelProps } from './StoryboardBuilderPanel';
import type { DialogueProps } from './StoryboardDialogue.client';
import { StoryboardPanelEditor, StoryboardRetouchAction, type ShotSelection } from './StoryboardPanelEditor.client';
import { StoryboardSceneMilo } from './StoryboardSceneMilo.client';
import { StoryboardRecentRail } from './StoryboardRecentRail';
import { StoryboardShotMap } from './StoryboardShotMap';
import { StoryboardStage } from './StoryboardStage.client';
import { StoryboardVideoPrompt } from './StoryboardVideoPrompt.client';
import { StoryboardContinuationPreview, StoryboardSequenceNav, boardHeading } from './StoryboardSequence.client';
import { BoardDrawer, StoryboardDeskBar } from './StoryboardDeskBar.client';
import s from './storyboard-desk.module.css';

type Settings = { length: StoryboardLengthPresetId; orientation: StoryboardOrientation; tier: StoryboardTier;
  destination: StoryboardPreset };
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
  onContinue?: (script: StoryboardScript, startSec: number) => void;
  onCancelContinue: () => void;
  onLocate: (jobId: string) => void;
  onOlder?: () => void;
  historyError?: boolean;
  board: ReturnType<typeof storyboardSnapshot>;
  milo: StoryboardMiloOptions;
  layout: ReturnType<typeof storyboardSnapshot>['layout'];
  copy: StoryboardCopy;
  durationSec: number;
  editRate: ReturnType<typeof import('../_hooks/useStoryboardPricing').useStoryboardPricing>['editRate'];
  showRates: () => void;
  estimateBoards: (count: number) => string | null;
  separateEditsPrice: (count: number) => string | null;
  retryPrice: () => void;
  frameCount: number;
  klingFirstFrame: StoryboardGeneratedImage | null;
  canSendOpening: boolean;
  orientation: StoryboardOrientation;
  onApplyEdit: (retouch: StoryboardRetouch, script: StoryboardScript) => void;
  onApplyFilm: ReturnType<typeof import('../_hooks/useStoryboardVideoTransfer').useStoryboardVideoTransfer>['applyFilmToGenerator'];
  onApplyExample: (count: GridCount, portrait: boolean, prompt: string, audio?: boolean, resolution?: StoryboardVideoResolution, rescue?: boolean, seconds?: number, part?: 'key' | 'gate') => boolean;
  onApplyToGenerator: (opening: boolean, openingOnly: boolean, videoPrompt: string, generateAudio?: boolean, resolution?: StoryboardVideoResolution) => Promise<boolean>;
  onDownload: () => void;
  onSave: () => void;
  onSelectRecentOutput: (output: StoryboardRecentOutput) => void;
  recentOutputs: StoryboardRecentOutput[];
  recentOutputsLoading: boolean;
  running: boolean;
  saveLabel: string;
  saving: boolean;
  selectedImage: StoryboardGeneratedImage | null;
  destination: StoryboardPreset;
  onDestinationChange: (value: StoryboardPreset) => void;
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
  const [promptEditor, openPrompt] = useState(0);
  const [drawer, showDrawer] = useState(false);
  const [exporting, showExport] = useState(false);
  const [focus, setFocus] = useState(false);
  const [dialogue, setDialogue] = useState(false);
  const [selection, select] = useState<ShotSelection>({ panels: [], whole: false, edits: {} });
  // Keep the author's drafts on this board. A group direction must never
  // follow a different selection or become an edit of the entire picture.
  const [instructions, setInstructions] = useState<Record<string, string>>({});
  const panels = useRef<HTMLElement>(null);
  const count = isGridCount(props.frameCount) ? props.frameCount : 6;
  const player = useStoryboardPlayback(script.cuts);
  const { index } = player;
  const { submission, output } = builder;
  const portrait = props.orientation === 'portrait';
  const sample = !selectedImage && !props.previous && props.usingExample && brief.canPreview &&
    !Object.values(builder.references.assets).some(slots => slots.some(Boolean));
  const directions = selectedImage ? Array.from({ length: count }, (_, i) =>
    props.board.directions[i] || props.board.plannedFraming?.[i] || '') :
    props.plan.shots.map(shot => shot.direction ?? '');
  const labels = directions.map((text, i) => {
    const label = text.split(' — ')[0].trim();
    if (sample && !text) return props.example.shots[i]?.label;
    if (label) return label;
    return copy.shotLabel + ' ' + (i + 1);
  });
  const fields = scriptFields(script);
  const board = selectedImage ? { ...props.board, ...fields } : {
    ...props.board, ...fields, frameCount: count, layout: props.layout, orientation: props.orientation,
    subject: builder.prompt.subject.trim() || directions.find(value => value.trim()) || '', action: builder.prompt.action,
    directions, revision: undefined, sequence: undefined,
    plannedFraming: props.plan.shots.map(shot => shot.framing + '. ' + shot.actionBeat),
  };
  const demo = sample && brief.samplePages.length > 1 && (script.plannedBoards ?? 1) > 1 && count === 6;
  const lineage = demo ? sampleLineage(brief, portrait) : selectedImage ? storyboardLineage(activeJobId, board, selectedImage, recentOutputs, review.reviewedCuts) : [];
  const previous = props.previous;
  const ancestors = previous?.jobId && previous.storyboard
    ? storyboardLineage(previous.jobId, storyboardSnapshot(previous.storyboard, portrait), previous, recentOutputs, review.reviewedCuts)
    : lineage.slice(0, -1);
  const firstSecond = (previous ? ancestors.at(-1)?.end : undefined) ?? (demo ? lineage[brief.sampleNumber - 1] : lineage.at(-1))?.start ?? board.sequence?.startSec ??
    ((props.previous?.storyboard?.sequence?.startSec ?? 0) + (props.previous?.storyboard?.durationSec ?? 0));
  const scene: StoryboardContext = {
    ...(selectedImage ? { board: board.sequence?.number ?? 1 } : milo.scene),
    ...(demo && { board: brief.sampleNumber }),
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
  const current = scene.board ?? 1;
  const total = Math.max(Math.min(current, 3), script.plannedBoards ?? 1) as PlannedBoards;
  const film = buildStoryboardFilmPreview({ boards:lineage, cut, outputs:recentOutputs, review,
    demo:demo ? brief : undefined, key:props.draftKey });
  useStoryboardGuestLogin(milo.owner, {
    ...brief.draft, length: output.lengthPresetId, orientation: output.storyboardOrientation, tier: output.storyboardTier,
    destination: props.destination, resolution: cut.resolution,
    prompt: cut.modified ? { base: cut.suggested, text: cut.prompt } : undefined,
  });
  const onAudio = (value: boolean) => selectedImage ? review.change({ generateAudio: value }) : brief.setGenerateAudio(value);
  function onCuts(cuts: number[]) {
    player.pause();
    if (selectedImage) review.change({ cuts }); else props.onCutsChange(cuts);
  }
  // Keep the last manual rhythm as the basis for repeated +/- on saved
  // sheets too. No server request or image edit is involved in retiming.
  const baseline = useRef<{ cuts: number[]; scaled: string }>();
  function onDuration(seconds: number) {
    if (running || !supportsStoryboardDuration(cut.target, seconds)) return;
    player.pause();
    if (!selectedImage) { brief.setDuration(seconds); return; }
    const original = baseline.current?.scaled === script.cuts.join(',') ? baseline.current.cuts : script.cuts;
    const cuts = retimeStoryboardCuts(original, seconds);
    baseline.current = { cuts: original, scaled: cuts.join(',') };
    review.change({ cuts });
  }
  const destination = { copy, review, onDuration, cut, canUseOpeningOnly, crop, opening: props.klingFirstFrame, onAudio, onDestination: props.onDestinationChange };
  const chosen = selection.panels.filter(n => n <= count);
  const editing = Boolean(chosen.length || selection.whole);
  const whole = Boolean(selectedImage && (!props.onContinue || selection.whole));
  const scope = whole ? 'whole' : chosen.join(',');
  const instruction = editing ? instructions[scope] ?? '' : '';
  const visibleEdits = selectedShotEdits(whole ? undefined : chosen, selection.edits);
  const editIndex = chosen.includes(index + 1) ? index : (chosen[0] ?? index + 1) - 1;
  const audio: DialogueProps = {
    onCuts, savedBoard: Boolean(props.onContinue),
    copy, script, index: editIndex, cut, onAudio,
    open: dialogue, onOpen: setDialogue, onCue(cue) {
      const { cues } = scriptWithCues(script, editIndex, cue);
      if (selectedImage) review.change({ cues }); else brief.onCues(cues);
    },
  };
  const version = selectedImage ? activeJobId ?? 'image' : 'draft';
  const history = useStoryboardUndo(version, {
    draft: brief.draft, version: review.version, review: review.current ?? {}, instructions,
    edits: selection.edits, settings: {
      length: output.lengthPresetId, orientation: output.storyboardOrientation, tier: output.storyboardTier,
      destination: props.destination, resolution: cut.resolution,
    },
  }, restore => {
    if (!selectedImage) brief.restore(restore.draft);
    props.onRestoreConfiguration(restore.settings);
    setInstructions(restore.instructions);
    select(prior => ({ ...prior, edits: restore.edits }));
    review.replace(restore.review, restore.version);
    player.pause();
  }, running);

  async function continueBoard() {
    player.pause();
    if (!props.onContinue || running || !activeJobId) return;
    if (!scriptSave.matches(cut.savedScript) && !await scriptSave.save(cut.savedScript)) return;
    showDrawer(false);
    props.onContinue(cut.savedScript, firstSecond);
  }
  const scrollToChat = () => {
    if (window.matchMedia('(max-width: 880px)').matches) {
      requestAnimationFrame(() => panels.current?.scrollIntoView?.({ block: 'start' }));
    }
  };
  function closeSelection() {
    setDialogue(false);
    select(prior => ({ ...prior, panels: [], whole: false }));
  }
  function showPrompt() {
    player.pause();
    closeSelection();
    openPrompt(n => n + 1);
    scrollToChat();
  }
  function edit(i: number, withSound: boolean, add = false) {
    if (running) return;
    player.select(i);
    const n = i + 1;
    select(prior => ({ ...prior, whole: false, panels: add && selectedImage && props.onContinue
      ? prior.panels.includes(n) ? prior.panels.filter(item => item !== n) : [...prior.panels, n].sort((a, b) => a - b)
      : [n] }));
    const next = add && chosen.includes(n) ? chosen.find(shot => shot !== n) : n;
    setDialogue(withSound || Boolean(next && fields.soundByShot[next - 1]));
    scrollToChat();
  }
  const saveError = scriptSave.entry?.state === 'conflict' ? copy.saveConflict :
    scriptSave.entry?.state === 'error' ? copy.saveError : null;
  const notice = submission.error ?? saveError ?? submission.message;
  const title = selectedImage ? boardHeading(copy.boardLabel, board.durationSec, { number:current, startSec:firstSecond }) : sample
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
    showExport(true);
  };
  const exampleSheet = sample ? storyboardSampleSheet(count, portrait, props.example.rescue, props.example.part).src : undefined;
  const download = () => {
    if (!exampleSheet) return props.onDownload();
    const link = document.createElement('a');
    link.href = exampleSheet;
    const part = props.example.part ?? (props.example.rescue ? 'rescue' : '');
    link.download = 'High-Tide-' + (part ? part + '-' : '') + count + (portrait ? '-portrait' : '-landscape') + '.webp';
    link.click();
  };
  const send = () => {
    if (selectedImage) return props.onApplyToGenerator(cut.attached, cut.firstOnly, cut.prompt, cut.generateAudio, cut.resolution);
    return sample && props.onApplyExample(count, portrait, cut.prompt, cut.generateAudio, cut.resolution, props.example.rescue, board.durationSec, props.example.part);
  };
  function setPlan(n: PlannedBoards, preset: boolean) {
    player.pause();
    closeSelection();
    if (preset) {
      props.onDestinationChange('happywan');
      review.change({ openingOnly: false });
    }
    if (selectedImage) {
      review.change({ plannedBoards:n });
      if (preset) onDuration(15);
    } else brief.setPlan(n, preset ? 15 : undefined);
  }
  function newBoard() {
    if (!selectedImage && !sample && !milo.inputs.length && (builder.prompt.subject || builder.prompt.action || brief.directions.some(Boolean))
      && !window.confirm(copy.newDraftConfirm)) return;
    props.onNewBoard();
  }
  const quantity = whole ? 0 : chosen.length || 1;
  const { priceLabel: editPriceLabel, unavailable: editUnavailable, pricing } = props.editRate(quantity);
  const shotPanel = editing && (selectedImage ?
    <StoryboardPanelEditor onClose={closeSelection} image={selectedImage} board={board} audio={audio}
      selection={selection} onSelect={select} allowSelection={Boolean(props.onContinue)} running={running}
      instruction={instruction} onInstruction={value => setInstructions(prior => ({ ...prior, [scope]: value }))}/> :
    <StoryboardShotMap audio={audio} plan={props.plan} onChange={props.onDirectionChange}
      onClose={closeSelection} disabled={running}/>);
  const planned = Boolean(selectedImage || sample || board.subject.trim() || directions.some(Boolean) || fields.soundByShot.some(Boolean));
  const result = planned && <StoryboardVideoPrompt destination={destination} index={index} disabled={running}
    film={film} boardNumber={current}
    requestEdit={promptEditor} onShot={i => { player.select(i); if (editing) edit(i, false); }}/>;
  const rates = (!builder.overCapacity || selectedImage) && <StoryboardRates
    separatePrice={selectedImage && editing && quantity > 1 ? props.separateEditsPrice(quantity) : null}
    copy={copy} scriptView={!editing}
    dimensions={board.layout === 'visual' ? storyboardImageDimensions(count, props.orientation, output.storyboardTier, selectedImage) : undefined}
    boardPrice={selectedImage ? undefined : submission.priceUnavailable ? '—' : submission.activePrice}
    quantity={quantity} count={count} editRate={props.editRate} showRates={props.showRates}
    editPrice={!selectedImage && submission.priceUnavailable ? '—' : editPriceLabel}
    unavailable={editUnavailable || (!selectedImage && submission.priceUnavailable)} onRetry={props.retryPrice}/>;
  const { inputs, linkedBoards } = storyboardContinuity({
    scene, boards:previous ? ancestors : lineage, outputs:recentOutputs, review, milo,
    saved:Boolean(selectedImage), demo:demo ? brief : undefined, previous,
  });
  const context: StoryboardContext = { ...scene, editor: {
    linkedBoards,
    ...(film?.prompt && linkedBoards && { filmSeconds: film.cuts.at(-1) }),
    aspectRatio: portrait ? '9:16' : '16:9', seconds: script.cuts.at(-1)!,
    selected: whole ? [] : chosen, videoTarget: cut.target,
    pendingEdit: selectedImage ? instruction.trim() || undefined : undefined,
    videoPrompt: planned ? cut.prompt : undefined, sound: cut.generateAudio, resolution: cut.resolution, cues: script.cues,
    state: selectedImage ? 'saved' : sample ? 'example' : 'draft',
    illustration: sample ? props.example.part ?? (props.example.rescue ? 'rescue' : 'original') : undefined,
    firstSecond, boards: script.plannedBoards,
  } };
  const chat = <StoryboardSceneMilo copy={copy} disabled={running || builder.references.uploading}
    scene={context} milo={{ ...milo, inputs }}
    references={builder.references} message={brief.miloMessage} onMessage={brief.setMiloMessage}
    onUse={brief.prompt.onSubjectChange} onCues={cues => {
      if (selectedImage) review.change({ cues, generateAudio: true });
      else { brief.onCues(cues); brief.setGenerateAudio(true); }
    }}
    directions={directions.map((t, i) => (visibleEdits[i + 1] || t).slice(0, 150))}
    onChanges={(panels, next) => {
      player.select(panels[0] - 1);
      const edits = { ...selection.edits };
      panels.forEach(n => { edits[n] = next[n - 1]; });
      select({ whole: false, panels, edits });
    }} destination={destination} result={result} selection={shotPanel}
    revision={[chosen.join(','), promptEditor, current].join('/')} onNew={newBoard}
    onExample={!planned && !props.previous && !milo.inputs.length ? props.onToggleExample : undefined}/>;
  const empty = !planned && !editing && <div className={s.emptyStage}>
    <div className={s.emptyFrames} data-empty-shots={count}>
      {Array.from({ length:count }, (_, i) =>
        <button type="button" key={i} disabled={running} aria-label={copy.editShot + ' ' + (i + 1)}
          aria-pressed={i === index} onClick={() => edit(i, false)}>
          <span>{String(i + 1).padStart(2, '0')}</span><Plus size={18} aria-hidden/>
        </button>)}
    </div>
    <p>{copy.emptyGuide}</p>
  </div>;

  return <main className={s.app} data-storyboard-maker>
    <StoryboardDeskBar onExport={planned ? openExport : undefined} next={props.onContinue && continueBoard} history={history} copy={copy} blocked={running}
      script={cut.savedScript} save={selectedImage && props.onContinue ? scriptSave : undefined}
      open={open} create={newBoard}/>
    <div className={s.surface}>
      <StoryboardStage key={count + props.orientation} copy={copy} count={count} portrait={portrait} player={player} script={script}
        disabled={running} timingLinked={cut.timingLinked} onDrag={history.onDrag}
        onCuts={onCuts}
        output={selectedImage} example={sample ? props.example : undefined} annotated={board.layout === 'annotated'}
        rail={<>
          {!demo && total > 1 && current <= total && (!selectedImage || current < total) &&
            <StoryboardSchedule current={current} total={total} duration={board.durationSec} copy={copy}
              estimate={props.estimateBoards(total)} starts={ancestors.map(item => item.end - item.start)}
              onContinue={props.onContinue && !running ? continueBoard : undefined}/>}
          {props.previous ? <StoryboardContinuationPreview copy={copy} previous={props.previous} duration={props.durationSec}
            running={running} onBack={props.onCancelContinue}/> : (selectedImage || demo) && <StoryboardSequenceNav copy={copy}
            sequence={board.sequence} currentJobId={demo ? lineage[brief.sampleNumber - 1]?.jobId ?? null : activeJobId}
            disabled={running} boards={lineage} outputs={demo ? [] : recentOutputs}
            onLocate={demo ? id => {
              const next = lineage.find(item => item.jobId === id);
              if (!next) return;
              player.pause(); player.select(0); closeSelection(); brief.openSample(next.number as PlannedBoards);
            } : props.onLocate}/>}
        </>}
        subject={builder.prompt.subject} draftShots={props.plan.shots}
        directions={directions} labels={labels} editing={editing && !selection.whole ? chosen : undefined}
        inspect={(i, add) => edit(i, false, add || Boolean(selectedImage && editing))}
        edit={edit} onDownload={download} focused={focus} setFocused={setFocus}
        onVideo={showPrompt} empty={empty}
        settings={<fieldset className={s.tools} disabled={running}>
          <StoryboardSceneSettings destination={destination} fixedCount={demo} output={selectedImage ? undefined : {
            ...output, onLengthPresetSelect: value => { closeSelection(); output.onLengthPresetSelect(value); },
          }}/>
          {(!selectedImage || props.onContinue) && <StoryboardBoardCount copy={copy} amount={total} current={current}
            canSplit={current === 1 && (!sample || count === 6)} onPlan={setPlan} example={sample}/>}
          {sample && count === 6 && !props.example.part && <button type="button" className={s.exampleSwitch} aria-pressed={props.example.rescue}
            aria-label={props.example.rescue ? copy.seeOriginal : copy.tryRetouch}
            title={props.example.rescue ? copy.seeOriginal : copy.tryRetouch}
            onClick={() => { player.pause(); player.select(2); brief.toggleRescue(); }}>
            <Replace size={15}/><span>{props.example.rescue ? copy.seeOriginal : copy.tryRetouch}</span>
          </button>}
        </fieldset>}
        title={<StoryboardTitle copy={copy} title={title} sample={sample} name={script.name} open={open}
          onName={running || (selectedImage && !props.onContinue) ? undefined
            : name => selectedImage ? review.change({ name }) : brief.setName(name)} />}
        notice={notice && <p className={s.notice} role={submission.error || saveError ? 'alert' : 'status'}>{notice}</p>}/>
      <aside className={s.inspector} ref={panels} aria-label={copy.title}>
        <StoryboardBuilderPanel {...builder} destination={destination} planner={chat} script={cut.savedScript} rates={rates}
          saved={selectedImage && (editing ? <StoryboardRetouchAction audio={audio} selection={selection} running={running}
            allowSelection={Boolean(props.onContinue)} instruction={instruction}
            price={editPriceLabel} pricingReady={Boolean(pricing)} onClose={closeSelection}
            onApply={edit => props.onApplyEdit(edit, cut.savedScript)}/> : <div className={s.actions}>
            <button type="button" className={s.inline} disabled={props.saving} onClick={props.onSave}>
              <Save size={15}/> {props.saving ? copy.saving : props.saveLabel}
            </button>
            <button type="button" className={s.inline} onClick={props.onShowExample} disabled={running}>{copy.sceneDraft}</button>
          </div>)}
        />
      </aside>
    </div>
    {exporting && <StoryboardExport destination={destination} film={film} onFilm={props.onApplyFilm}
      boardNumber={current} guest={!milo.owner} title={script.name?.trim() || title} portrait={portrait}
      onClose={() => showExport(false)} onScene={() => { showExport(false); scrollToChat(); }}
      onPrompt={() => { showExport(false); showPrompt(); }}
      pendingChanges={Boolean(selectedImage && (instruction.trim() || Object.keys(visibleEdits).length))}
      image={selectedImage?.url} sample={exampleSheet} onDownload={download} onSend={send}
      save={selectedImage && props.onContinue ? scriptSave : undefined}/>}
    {drawer && <BoardDrawer copy={copy} onClose={() => showDrawer(false)}>
      <div className={s.actions}>
        {!props.previous && <button type="button" className={s.outline} onClick={() => {
          showDrawer(false);
          if (selectedImage) props.onShowExample();
          if (!selectedImage || !props.usingExample) props.onToggleExample();
          closeSelection();
        }}>{!selectedImage && props.usingExample ? copy.undoBrief : copy.viewDemo}</button>}
        {selectedImage && <button type="button" className={s.outline} onClick={newBoard}>{copy.newBoard}</button>}
        {selectedImage && <button type="button" onClick={props.onShowExample} className={s.inline}>{copy.sceneDraft}</button>}
        {props.onContinue && <button type="button" className={s.smallPrimary} onClick={continueBoard}>{copy.nextBoard}</button>}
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
