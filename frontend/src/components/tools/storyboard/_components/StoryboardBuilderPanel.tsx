import type { ReactNode } from 'react';
import type { StoryboardLayout } from '@/lib/storyboard-grid';
import { Check, GalleryHorizontal, Loader2, NotebookText, Plus } from 'lucide-react';
import { AssetDropzone, type AssetSlotAttachment } from '@/components/AssetDropzone';
import type { EngineCaps, EngineInputField } from '@/types/engines';
import { STORYBOARD_STYLE_OPTIONS } from '../_lib/storyboard-workspace-config';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import type { StoryboardStyle, StoryboardTargetModel } from '../_lib/storyboard-prompt';
import {
  getStoryboardOutputConfig,
  getStoryboardLengthPreset,
  STORYBOARD_LENGTH_PRESETS,
  STORYBOARD_ORIENTATION_OPTIONS,
  STORYBOARD_TIER_OPTIONS,
  type StoryboardLengthPresetId,
  type StoryboardOrientation,
  type StoryboardTier,
} from '../_lib/storyboard-templates';

export type StoryboardOptionalField = 'action' | 'dialogue' | 'visualNotes';

export type StoryboardBuilderPanelProps = {
  copy: StoryboardCopy;
  continuing?: boolean;
  overCapacity?: boolean;
  prompt: {
    subject: string;
    action: string;
    dialogue: string;
    visualNotes: string;
    activeOptionalField: StoryboardOptionalField | null;
    onSubjectChange: (value: string) => void;
    onActionChange: (value: string) => void;
    onDialogueChange: (value: string) => void;
    onVisualNotesChange: (value: string) => void;
    onOptionalFieldToggle: (field: StoryboardOptionalField) => void;
  };
  references: {
    field: EngineInputField;
    engine: EngineCaps;
    assets: Record<string, (AssetSlotAttachment | null)[]>;
    onFile: (field: EngineInputField, file: File, slotIndex?: number) => void | Promise<void>;
    onRemove: (field: EngineInputField, index: number) => void;
    onOpenLibrary: (field: EngineInputField, slotIndex?: number) => void;
    onError: (message: string) => void;
  };
  target: {
    targetModel: StoryboardTargetModel;
    style: StoryboardStyle;
    onTargetChange: (target: StoryboardTargetModel) => void;
    onStyleChange: (style: StoryboardStyle) => void;
  };
  output: {
    layout: StoryboardLayout;
    onLayoutChange: (layout: StoryboardLayout) => void;
    storyboardOrientation: StoryboardOrientation;
    lengthPresetId: StoryboardLengthPresetId;
    storyboardTier: StoryboardTier;
    tierPriceLabels: Record<StoryboardTier, string>;
    onOrientationSelect: (orientation: StoryboardOrientation) => void;
    onLengthPresetSelect: (presetId: StoryboardLengthPresetId) => void;
    onTierChange: (tier: StoryboardTier) => void;
  };
  submission: {
    activePrice: string;
    signedIn: boolean;
    priceUnavailable: boolean;
    retryPrice: () => void;
    canRun: boolean;
    running: boolean;
    error: string | null;
    message: string | null;
    onGenerate: () => void;
  };
};


const textArea = 'block w-full resize-y rounded-xl border border-border bg-bg px-3 py-2.5 text-sm leading-5 text-text-primary outline-none placeholder:text-text-muted focus:border-text-primary focus:ring-1 focus:ring-text-primary dark:bg-white/[0.04]';

export function StoryboardBuilderPanel({ copy, prompt, references, target, output, submission, continuing, overCapacity }: StoryboardBuilderPanelProps) {
  const opening = target.targetModel === 'kling';
  const fields = {
    action: [copy.actionLabel, copy.actionPlaceholder, prompt.onActionChange],
    dialogue: [copy.dialogueLabel, copy.dialoguePlaceholder, prompt.onDialogueChange],
    visualNotes: [copy.visualNotesLabel, copy.visualNotesPlaceholder, prompt.onVisualNotesChange],
  } as const;
  const active = prompt.activeOptionalField;
  const config = getStoryboardOutputConfig(output.storyboardTier, output.storyboardOrientation, output.layout,
    getStoryboardLengthPreset(output.lengthPresetId).frameCount);
  const resolution = config.customImageSize ? `${config.customImageSize.width}×${config.customImageSize.height}` : config.resolution.replace('x', '×');
  const tiers = { hd: copy.hdTier, '4k': copy.fourKTier, ultra: copy.ultraTier };
  return (
    <section className="min-w-0 rounded-2xl border border-border bg-surface p-4 text-text-primary dark:border-white/10 dark:bg-surface-glass-90 lg:p-5">
      <fieldset disabled={submission.running} className="min-w-0 space-y-4">
        <BuilderStep title={continuing ? copy.continueScene : copy.subjectStepTitle}>
          <textarea id="storyboard-scene" aria-label={copy.subjectLabel} className={textArea} rows={3}
            value={prompt.subject} maxLength={2200} placeholder={continuing ? copy.continueScene : copy.subjectPlaceholder}
            onChange={(event) => prompt.onSubjectChange(event.currentTarget.value)} />
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {(Object.keys(fields) as StoryboardOptionalField[]).map((field) => (
              <OptionalPromptButton key={field} label={fields[field][0]} active={active === field}
                filled={Boolean(prompt[field].trim())} onClick={() => prompt.onOptionalFieldToggle(field)} />
            ))}
          </div>
          {active ? (
            <textarea autoFocus key={active} aria-label={fields[active][0]} placeholder={fields[active][1]}
              className={`mt-2 ${textArea}`} rows={3} value={prompt[active]}
              maxLength={active === 'dialogue' ? 3000 : active === 'action' ? 2600 : 2000}
              onChange={(event) => fields[active][2](event.currentTarget.value)} />
          ) : null}
          {active === 'dialogue' && <p className="mt-1 text-xs leading-5 text-text-secondary">{copy.dialogueGuide}</p>}
        </BuilderStep>

        <AssetDropzone
          engine={references.engine}
          field={references.field}
          required={false}
          role="reference"
          assets={references.assets[references.field.id] ?? []}
          disabled={submission.running}
          density="strip"
          onSelect={(field, file, slotIndex) => { void references.onFile(field, file, slotIndex); }}
          onOpenLibrary={references.onOpenLibrary}
          onRemove={references.onRemove}
          onError={references.onError}
        />
        <BuilderStep title={copy.styleStepTitle}>
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-surface-2 p-1 dark:bg-white/[0.06]">
            {STORYBOARD_STYLE_OPTIONS.map((style) => (
              <ChoiceButton key={style} active={target.style === style} onClick={() => target.onStyleChange(style)}>
                {copy.styles[style]}
              </ChoiceButton>
            ))}
          </div>
        </BuilderStep>
        <BuilderStep title={copy.lengthStepTitle}>
          <div className="grid grid-cols-3 gap-1.5">
            {STORYBOARD_LENGTH_PRESETS.map((preset) => (
              <ChoiceButton key={preset.id} active={output.lengthPresetId === preset.id} outlined
                onClick={() => output.onLengthPresetSelect(preset.id)}>
                <span>{preset.frameCount} {copy.framesLabel}</span>
                <span className="text-[11px] font-normal text-text-secondary">{preset.durationSec} s</span>
              </ChoiceButton>
            ))}
          </div>
        </BuilderStep>
        <BuilderStep title={copy.layoutTitle}>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1 dark:bg-white/[0.06]">
            <ChoiceButton active={output.layout === 'visual'} onClick={() => output.onLayoutChange('visual')}>
              <GalleryHorizontal size={15} aria-hidden />{copy.visualBoard}
            </ChoiceButton>
            <ChoiceButton active={output.layout === 'annotated'} onClick={() => output.onLayoutChange('annotated')}>
              <NotebookText size={15} aria-hidden />{copy.annotatedBoard}
            </ChoiceButton>
          </div>
        </BuilderStep>
        <BuilderStep title={copy.formatLabel}>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1 dark:bg-white/[0.06]">
            {STORYBOARD_ORIENTATION_OPTIONS.map((orientation) => (
              <ChoiceButton key={orientation} active={output.storyboardOrientation === orientation}
                onClick={() => output.onOrientationSelect(orientation)}>
                <span aria-hidden className={`rounded-[2px] border border-current ${orientation === 'portrait' ? 'h-4 w-2.5' : 'h-2.5 w-4'}`} />
                {orientation === 'portrait' ? '9:16' : '16:9'}
              </ChoiceButton>
            ))}
          </div>
        </BuilderStep>
        <BuilderStep title={`${copy.tierLabel} · ${resolution}`}>
          <div className="grid grid-cols-3 gap-1.5">
            {STORYBOARD_TIER_OPTIONS.map((tier) => (
              <ChoiceButton key={tier} active={output.storyboardTier === tier} outlined onClick={() => output.onTierChange(tier)}>
                {tiers[tier]}
                {submission.signedIn && !overCapacity ? <span className="text-[11px] font-normal text-text-secondary">{output.tierPriceLabels[tier]}</span> : null}
              </ChoiceButton>
            ))}
          </div>
        </BuilderStep>
        <div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs leading-5 text-text-secondary">
            <input type="checkbox" className="size-4 shrink-0 accent-current" checked={opening}
              onChange={(event) => target.onTargetChange(event.currentTarget.checked ? 'kling' : 'seedance')} />
            {copy.includeOpening}
          </label>
          {opening && submission.signedIn ? <p className="mt-1 text-xs text-text-secondary">{copy.openingHelp}</p> : null}
        </div>
        {continuing && <p className={`text-xs leading-5 ${overCapacity ? 'text-danger' : 'text-text-secondary'}`} role="status">{copy.continuationRef}</p>}
        {submission.priceUnavailable && !overCapacity ? (
          <p role="status" className="text-sm">{copy.priceUnavailable} · <button type="button" className="underline" onClick={submission.retryPrice}>{copy.retryPrice}</button></p>
        ) : null}
        <button type="button" disabled={!submission.canRun} onClick={submission.onGenerate}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-text-primary px-3 py-2.5 text-sm font-semibold text-bg transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60">
          {submission.running ? <Loader2 className="size-4 animate-spin" /> : null}
          {submission.running ? copy.generating : copy.generate}
          {submission.signedIn && !overCapacity && !submission.priceUnavailable ? <span>· {submission.activePrice}</span> : null}
        </button>
      </fieldset>
      <p className="mt-2 text-center text-xs leading-4 text-text-secondary">{copy.generationFootnote}</p>
      {submission.error ? <p role="alert" className="mt-3 break-words text-sm text-danger">{submission.error}</p> : null}
      {submission.message ? <p role="status" className="mt-3 text-sm text-text-secondary">{submission.message}</p> : null}
    </section>
  );
}

function BuilderStep({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title}>
      <h2 className="mb-2 text-sm font-semibold tracking-tight">{title}</h2>
      {children}
    </div>
  );
}

function ChoiceButton({ children, active, onClick, outlined }: { children: ReactNode; active: boolean; onClick: () => void; outlined?: boolean }) {
  const surface = active
    ? 'border-text-primary/70 bg-surface shadow-sm ring-1 ring-inset ring-text-primary/10 dark:bg-white/15'
    : `${outlined ? 'border-border' : 'border-transparent'} text-text-secondary hover:bg-bg`;
  return (
    <button type="button" aria-pressed={active} onClick={onClick}
      className={`flex min-h-9 flex-wrap items-center justify-center gap-x-1.5 rounded-lg border px-1 py-1.5 text-xs font-semibold transition ${surface}`}>
      {children}
    </button>
  );
}

function OptionalPromptButton({ label, filled, active, onClick }: { label: string; filled: boolean; active: boolean; onClick: () => void }) {
  const Icon = filled ? Check : Plus;
  return (
    <button type="button" aria-expanded={active} onClick={onClick}
      className={`inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border text-xs font-medium hover:bg-surface-2 ${active || filled ? 'border-text-primary/60 bg-surface-2' : 'border-border'}`}>
      <Icon aria-hidden className="size-3.5" />{label}
    </button>
  );
}
