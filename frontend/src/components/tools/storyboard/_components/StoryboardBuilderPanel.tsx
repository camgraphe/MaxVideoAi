import type { ReactNode } from 'react';
import { storyboardGrid, type StoryboardLayout } from '@/lib/storyboard-grid';
import s from './storyboard-desk.module.css';
import type { StoryboardScript } from '@/lib/storyboard-script';
import { ArrowRight, Check, ChevronRight, Loader2, Minus, Plus } from 'lucide-react';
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
    openingPrice: string | null;
    showAdvanced: (open: boolean) => void;
    signedIn: boolean;
    priceUnavailable: boolean;
    retryPrice: () => void;
    canRun: boolean;
    running: boolean;
    error: string | null;
    message: string | null;
    onGenerate: (script?: StoryboardScript) => void;
  };
};


export function StoryboardBuilderPanel({ copy, prompt, references, target, output, submission, continuing, overCapacity,
  script, planner, preface }: StoryboardBuilderPanelProps & {
    script: StoryboardScript; planner: ReactNode; preface?: ReactNode;
  }) {
  const opening = target.targetModel === 'kling';
  const count = getStoryboardLengthPreset(output.lengthPresetId).frameCount;
  const grid = storyboardGrid(count, output.storyboardOrientation === 'portrait');
  const fields = {
    action: [copy.actionLabel, copy.actionPlaceholder, prompt.onActionChange],
    dialogue: [copy.dialogueLabel, copy.dialoguePlaceholder, prompt.onDialogueChange],
    visualNotes: [copy.visualNotesLabel, copy.visualNotesPlaceholder, prompt.onVisualNotesChange],
  } as const;
  const active = prompt.activeOptionalField;
  const config = getStoryboardOutputConfig(output.storyboardTier, output.storyboardOrientation, output.layout, count);
  const resolution = config.customImageSize ? `${config.customImageSize.width}×${config.customImageSize.height}` : config.resolution.replace('x', '×');
  const tiers = { hd: copy.hdTier, '4k': copy.fourKTier, ultra: copy.ultraTier };
  return <fieldset disabled={submission.running} className={s.form}>
    <div className={s.scroller}>
      {continuing && preface}
      <div className={s.group}>
        <div className={s.heading}>
          <label htmlFor="storyboard-scene"><strong>{continuing ? copy.continueScene : copy.subjectStepTitle}</strong></label>
          {!continuing && preface}
        </div>
        <textarea id="storyboard-scene" aria-label={copy.subjectLabel} rows={4} value={prompt.subject} maxLength={2200}
          placeholder={continuing ? copy.continueScene : copy.subjectPlaceholder}
          onChange={event => prompt.onSubjectChange(event.currentTarget.value)} />
      </div>
      <div className={s.optionals}>
        {(Object.keys(fields) as StoryboardOptionalField[]).map(field => {
          const Icon = active === field ? Minus : prompt[field].trim() ? Check : Plus;
          return <button key={field} type="button" aria-expanded={active === field} onClick={() => prompt.onOptionalFieldToggle(field)}>
            <Icon size={15} aria-hidden />{fields[field][0]}
          </button>;
        })}
      </div>
      {active && <div className={s.group}>
        <textarea autoFocus key={active} aria-label={fields[active][0]} placeholder={fields[active][1]}
          rows={3} value={prompt[active]} maxLength={active === 'dialogue' ? 3000 : active === 'action' ? 2600 : 2000}
          onChange={event => fields[active][2](event.currentTarget.value)} />
        {active === 'dialogue' && <p className={s.help}>{copy.dialogueGuide}</p>}
      </div>}
      {planner}
      <div className={s.refs}>
        <AssetDropzone engine={references.engine} field={references.field} required={false} role="reference"
          assets={references.assets[references.field.id] ?? []} disabled={submission.running} density="strip"
          onSelect={(field, file, slotIndex) => { void references.onFile(field, file, slotIndex); }}
          onOpenLibrary={references.onOpenLibrary} onRemove={references.onRemove} onError={references.onError} />
        {continuing && <p className={overCapacity ? s.warning : s.help} role="status">{copy.continuationRef}</p>}
      </div>
      <div className={s.settings}>
        <div className={s.row} role="group" aria-label={copy.shotsTab}>
          <span>{copy.shotsTab}</span>
          <div className={s.choices}>
            {STORYBOARD_LENGTH_PRESETS.map(preset => <button key={preset.id} type="button"
              aria-pressed={output.lengthPresetId === preset.id} aria-label={`${preset.frameCount} ${copy.framesLabel} · ${preset.durationSec} s`}
              onClick={() => output.onLengthPresetSelect(preset.id)}>{preset.frameCount}</button>)}
          </div>
        </div>
        <div className={s.row} role="group" aria-label={copy.formatLabel}>
          <span>{copy.format}</span>
          <div className={s.choices}>{STORYBOARD_ORIENTATION_OPTIONS.map(orientation => <button type="button" key={orientation}
            aria-pressed={output.storyboardOrientation === orientation} onClick={() => output.onOrientationSelect(orientation)}>
            {orientation === 'portrait' ? '9:16' : '16:9'}
          </button>)}</div>
        </div>
        <label className={s.row}><span>{copy.styleLabel}</span>
          <select value={target.style} onChange={event => target.onStyleChange(event.currentTarget.value as StoryboardStyle)}>
            {STORYBOARD_STYLE_OPTIONS.map(style => <option key={style} value={style}>{copy.styles[style]}</option>)}
          </select>
        </label>
        <label className={s.row}><span>{copy.tierLabel}</span>
          <select value={output.storyboardTier} onChange={event => output.onTierChange(event.currentTarget.value as StoryboardTier)}>
            {STORYBOARD_TIER_OPTIONS.map(tier => <option key={tier} value={tier}>
              {tiers[tier]}{!overCapacity && output.tierPriceLabels[tier] !== '...' ? ' · ' + output.tierPriceLabels[tier] : ''}
            </option>)}
          </select>
        </label>
      </div>
      <details className={s.disclosure} onToggle={event => submission.showAdvanced(event.currentTarget.open)}>
        <summary><ChevronRight size={17} />{copy.advanced}
          <small>{[output.layout === 'annotated' ? copy.annotatedBoard : '', opening ? '+ HD' : ''].filter(Boolean).join(' · ')}</small>
        </summary>
        <div className={s.group}>
          <label className={s.check}>
            <input type="checkbox" checked={output.layout === 'annotated'}
              onChange={e => output.onLayoutChange(e.currentTarget.checked ? 'annotated' : 'visual')} />
            {copy.annotatedBoard}
          </label>
          <span className={s.help}>{output.layout === 'visual' ? copy.cleanSheet : copy.annotatedGuide} · {resolution}</span>
          <label className={s.check}><input type="checkbox" checked={opening}
            onChange={event => target.onTargetChange(event.currentTarget.checked ? 'kling' : 'seedance')} />
            <span>{copy.includeOpening}</span>
            {submission.openingPrice && <strong className={s.supplement}>+{submission.openingPrice}</strong>}
          </label>
          <p className={s.help}>{output.layout === 'visual' ? copy.openingHelp : copy.firstFrameRate}</p>
        </div>
      </details>
    </div>
    <div className={s.footer}>
      <button type="button" disabled={!submission.canRun} onClick={() => submission.onGenerate(script)} className={s.primary}>
        {submission.running ? copy.generating : copy.generate}
        {!overCapacity && !submission.priceUnavailable && submission.activePrice !== '...' ? <span>· {submission.activePrice}</span> : null}
        {submission.running ? <Loader2 className="animate-spin" size={18} /> : <ArrowRight size={18}/>}
      </button>
      <p className={s.help}>{(opening ? copy.generationWithOpening : copy.generationFootnote)
        .replace('{cols}', String(grid.columns)).replace('{rows}', String(grid.rows))}</p>
    </div>
  </fieldset>;
}
