/* eslint-disable @next/next/no-img-element */
'use client';

import { useState } from 'react';
import { buildStoryboardGeneratorPrompt, resolveStoryboardGeneratorAudioEnabled } from '@/lib/storyboard-generator-handoff';
import { storyboardCuts } from '@/lib/storyboard-timing';
import { StoryboardTiming } from './StoryboardTiming.client';
import { isGridCount } from '@/lib/storyboard-grid';
import { VisualBoardViewer } from './StoryboardViewer.client';
import { reviewStoryboardPrompt } from '../_lib/storyboard-review';
import { storyboardLineage } from '../_lib/storyboard-lineage';
import { boardHeading, StoryboardContinuationPreview, StoryboardSequenceNav } from './StoryboardSequence.client';
import type { ShotEdits } from '../_lib/storyboard-revision';
import { StoryboardPanelEditor } from './StoryboardPanelEditor.client';
import { Download, Play, Save } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { ImageGenerationResponse } from '@/types/image-generation';
import { getStoryboardDestination, storyboardHasNativeSound, STORYBOARD_DESTINATIONS, STORYBOARD_OPENING_DESTINATION, type StoryboardDestinationId } from '@/lib/storyboard-destinations';
import type { StoryboardExample } from '@/lib/storyboard-example';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import type { StoryboardOrientation } from '../_lib/storyboard-templates';
import type { StoryboardShotPlan } from '../_lib/storyboard-shot-plan';
import type { StoryboardRecentOutput } from '../_hooks/useStoryboardRecentOutputs';
import type { storyboardSnapshot } from '../_lib/storyboard-revision';
import { StoryboardVideoPrompt } from './StoryboardVideoPrompt.client';
import { StoryboardIllustration } from './StoryboardIllustration.client';
import { StoryboardRecentRail } from './StoryboardRecentRail';
import { StoryboardPlanAssistant } from './StoryboardPlanAssistant.client';
import { videoContext, type StoryboardMiloOptions } from '../_lib/storyboard-milo';
import type { useStoryboardReview } from '../_hooks/useStoryboardReview';
import { StoryboardDraftPreview } from './StoryboardDraftPreview.client';
import { StoryboardShotMap } from './StoryboardShotMap';

type StoryboardGeneratedImage = ImageGenerationResponse['images'][number];

type StoryboardResultPanelProps = {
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
  editPriceLabel: string;
  editPricingReady: boolean;
  editPriceUnavailable: boolean;
  retryPrice: () => void;
  frameCount: number;
  klingFirstFrame: StoryboardGeneratedImage | null;
  canSendOpening: boolean;
  orientation: StoryboardOrientation;
  onApplyEdit: (panels?: number[], cuts?: number[], edits?: ShotEdits) => void;
  onApplyToGenerator: (opening: boolean, openingOnly: boolean, videoPrompt: string, generateAudio?: boolean) => void;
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
  example: StoryboardExample;
  usingExample: boolean;
  onToggleExample: () => void;
  onShowExample: () => void;
  plan: StoryboardShotPlan;
  cuts: number[];
  onCutsChange: (value: number[]) => void;
  onDirectionChange: (index: number, value: string) => void;
};

const families = Array.from(new Set(STORYBOARD_DESTINATIONS.map((entry) => entry.family)));

export function StoryboardResultPanel(props: StoryboardResultPanelProps) {
  const { activeRecentOutputId, copy, recentOutputs, recentOutputsLoading, onSelectRecentOutput, running, selectedImage } = props;
  return (
    <section className={`min-w-0 text-text-primary ${selectedImage ? '' : 'max-lg:row-start-1'}`} aria-busy={running}>
      {selectedImage ? (
        <GeneratedBoard key={selectedImage.url} {...props} selectedImage={selectedImage} />
      ) : (
        <div className="space-y-4">
          {props.previous ? <StoryboardContinuationPreview copy={copy} previous={props.previous} duration={props.durationSec}
            running={running} onBack={props.onCancelContinue} /> : <StoryboardIllustration key={"example-" + props.frameCount} cuts={props.cuts} layout={props.layout} orientation={props.orientation}
            durationSec={props.durationSec} example={props.example} copy={copy} running={running}
            usingExample={props.usingExample} onToggle={props.onToggleExample} />}
          {isGridCount(props.frameCount) && <StoryboardPlanAssistant key={"plan-" + props.frameCount} copy={copy} disabled={running} milo={props.milo}
            scene={{ ...props.milo.scene, count: props.frameCount, cuts: props.cuts, orientation: props.orientation, layout: props.layout }}
            directions={props.plan.shots.map(shot => shot.direction ?? '')} />}
          <StoryboardShotMap expanded={props.previous ? true : undefined} key={`${props.previous?.jobId ?? "draft"}-${props.frameCount}`} plan={props.plan} cuts={props.cuts} onCutsChange={props.onCutsChange} copy={copy} onChange={props.onDirectionChange} disabled={running} />
          <StoryboardDraftPreview copy={copy} scene={props.milo.scene} example={props.example} destination={props.destination}
            durationSec={props.durationSec} cuts={props.cuts} plan={props.plan} layout={props.layout} orientation={props.orientation} />
        </div>
      )}
      {recentOutputs.length || recentOutputsLoading ? (
        <StoryboardRecentRail activeOutputId={activeRecentOutputId} copy={copy} loading={recentOutputsLoading}
          outputs={recentOutputs} onSelect={(output) => { if (!running) onSelectRecentOutput(output); }} />
      ) : null}
      {props.onOlder && <button type="button" className="min-h-11 text-sm underline underline-offset-2" onClick={props.onOlder}
        disabled={running || recentOutputsLoading}>{copy.loadOlder}</button>}
      {props.historyError && <p className="text-sm text-text-secondary" role="status">{copy.previousMissing}</p>}
    </section>
  );
}

function GeneratedBoard({
  copy, board, milo, review, durationSec, editInstruction, editPriceLabel, editPricingReady, editPriceUnavailable, retryPrice,
  frameCount, klingFirstFrame, canSendOpening, orientation, onApplyEdit, onApplyToGenerator, onDownload, onEditInstructionChange,
  onSave, onShowExample, onContinue, activeJobId, onLocate, recentOutputs, running, saveLabel, saving, selectedImage, destination, onDestinationChange,
}: StoryboardResultPanelProps & { selectedImage: StoryboardGeneratedImage }) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const { useOpening = true, openingOnly = false, cuts: cutEdits, prompts: edits = {} } = review.current ?? {};
  const allowOpeningOnly = Boolean(canSendOpening && klingFirstFrame?.url && klingFirstFrame.url !== selectedImage.url);
  const firstOnly = openingOnly && allowOpeningOnly;
  const target = firstOnly ? STORYBOARD_OPENING_DESTINATION.id : destination;
  const nativeSound = storyboardHasNativeSound(target);
  const generateAudio = nativeSound ? undefined
    : review.current?.generateAudio ?? resolveStoryboardGeneratorAudioEnabled(target, board.dialogue);
  const opening = (firstOnly || getStoryboardDestination(destination)?.opening) ? klingFirstFrame : null;
  const attached = firstOnly || useOpening ? opening : null;
  const cuts = isGridCount(frameCount) ? storyboardCuts(frameCount, durationSec, cutEdits ?? board.cuts) : undefined;
  const variant = target + (attached ? '/opening' : '');
  const suggested = buildStoryboardGeneratorPrompt({ ...board, cuts, targetModel: target, startFrameImageUrl: attached?.url });
  const { prompt, timingLinked } = reviewStoryboardPrompt(edits[variant], suggested, frameCount);
  const modified = prompt !== suggested;
  const updatePrompt = (text: string) => review.change({ prompts: { ...edits, [variant]: { base: suggested, text } } });
  const portrait = orientation === 'portrait';
  return (
    <div id="storyboard-render" className="scroll-mt-24 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">{boardHeading(copy.boardLabel, durationSec, board.sequence)}</h2>
          <p className="text-sm text-text-secondary">{frameCount} {copy.framesLabel} · {durationSec} s · {portrait ? '9:16' : '16:9'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {board.layout === 'visual' && isGridCount(frameCount) && (
            <>
              <Button type="button" variant="outline" size="sm" disabled={running} onClick={() => setPreviewOpen(true)}>
                <Play className="size-4" />{copy.previewGrid}
              </Button>
              {previewOpen && <VisualBoardViewer src={selectedImage.url} count={frameCount} portrait={portrait}
                sheetAspect={selectedImage.width && selectedImage.height ? selectedImage.width / selectedImage.height : undefined}
                cuts={cuts} directions={board.directions} copy={copy} start={0} play durationSec={durationSec} onClose={() => setPreviewOpen(false)} />}
            </>
          )}
          <Button type="button" variant="outline" size="sm" onClick={onDownload}><Download className="size-4" />{copy.download}</Button>
          <Button type="button" variant="outline" size="sm" disabled={saving} onClick={onSave}>
            <Save className="size-4" />{saving ? copy.generating : saveLabel}
          </Button>
        </div>
      </div>
      <StoryboardSequenceNav copy={copy} sequence={board.sequence} currentJobId={activeJobId} disabled={running}
        boards={storyboardLineage(activeJobId, board, selectedImage, recentOutputs, review.reviewedCuts)}
        outputs={recentOutputs} onLocate={onLocate} />
      <StoryboardPanelEditor copy={copy} milo={milo} board={board} image={selectedImage} frameCount={frameCount} portrait={portrait} cuts={cuts}
        running={running} instruction={editInstruction} price={editPriceLabel} pricingReady={editPricingReady} unavailable={editPriceUnavailable}
        retry={retryPrice} onInstruction={onEditInstructionChange} onApply={onApplyEdit} onContinue={onContinue} />
      <fieldset disabled={running} className="min-w-0 space-y-3 rounded-xl border border-border bg-surface p-4 dark:bg-white/[0.04]">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 basis-44 text-sm font-semibold">
            {copy.modelStepTitle}
            <select className="mt-1 block h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-text-primary"
              value={target} onChange={(event) => {
                review.change({ openingOnly: event.target.value === STORYBOARD_OPENING_DESTINATION.id });
                const next = getStoryboardDestination(event.target.value);
                if (next) onDestinationChange(next.id);
              }}>
              {families.map((family) => (
                <optgroup key={family} label={family}>
                  {STORYBOARD_DESTINATIONS.filter((entry) => entry.family === family).map(({ id, label }) => (
                    <option key={id} value={id}>{label}</option>
                  ))}
                </optgroup>
              ))}
              {allowOpeningOnly ? (
                <optgroup label={copy.openingOnly}>
                  <option value={STORYBOARD_OPENING_DESTINATION.id}>{STORYBOARD_OPENING_DESTINATION.label}</option>
                </optgroup>
              ) : null}
            </select>
          </label>
        </div>
        {firstOnly && opening ? (
          <div className="flex items-center gap-3 rounded-lg bg-bg p-2 text-sm" role="status">
            <img src={opening.thumbUrl ?? opening.url} alt={copy.klingFirstFrameTitle} className="h-14 w-20 shrink-0 rounded-md object-cover" />
            <span>{copy.openingOnlyHelp}</span>
          </div>
        ) : opening ? (
          <label className="flex cursor-pointer items-center gap-3 rounded-lg bg-bg p-2 text-sm">
            <input type="checkbox" className="size-4 shrink-0" checked={useOpening} onChange={(event) => review.change({ useOpening: event.currentTarget.checked })} />
            <img src={opening.thumbUrl ?? opening.url} alt={copy.klingFirstFrameTitle} className="h-14 w-20 rounded-md object-cover" />
            <span>{copy.useOpening}<small className="block text-text-secondary">{copy.klingFirstFrameMeta}</small></span>
          </label>
        ) : null}
        {!firstOnly ? <p className="text-xs leading-5 text-text-secondary">{copy.sendHelp}</p> : null}
        {board.sequence?.startSec ? <p className="text-xs text-text-secondary">{copy.localShots}</p> : null}
        {cuts && <StoryboardTiming copy={copy} cuts={cuts} disabled={!timingLinked} onChange={value => review.change({ cuts: value })} />}
        {nativeSound ? <p className="text-xs leading-5 text-text-secondary">{copy.nativeAudio}</p> : (
          <div className="space-y-1">
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={generateAudio} className="size-4 shrink-0"
                onChange={event => review.change({ generateAudio: event.currentTarget.checked })} />
              {copy.generateAudio}
            </label>
            {!generateAudio && board.dialogue && <p className="text-xs text-text-secondary">{copy.audioMuted}</p>}
          </div>
        )}
        <StoryboardVideoPrompt copy={copy} timingLinked={timingLinked} prompt={prompt} locale={milo.locale}
          context={milo.owner ? videoContext(milo.owner, board, cuts, target, Boolean(attached), milo, generateAudio) : undefined}
          expectedImages={attached && !firstOnly ? 2 : 1} changed={modified} onChange={updatePrompt}
          onReset={() => updatePrompt(suggested)} onSend={text => onApplyToGenerator(Boolean(attached), firstOnly, text, generateAudio)} />
      </fieldset>
      <button type="button" className="text-sm text-text-secondary underline underline-offset-4" disabled={running} onClick={onShowExample}>
        {copy.viewExample}
      </button>
    </div>
  );
}
