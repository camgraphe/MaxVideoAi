import type { ReactNode } from 'react';
import { ArrowRight, ChevronDown, Loader2 } from 'lucide-react';
import type { StoryboardScript } from '@/lib/storyboard-script';
import type { AssetSlotAttachment } from '@/components/AssetDropzone';
import type { EngineCaps, EngineInputField } from '@/types/engines';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import { STORYBOARD_TIER_OPTIONS, type StoryboardLengthPresetId, type StoryboardOrientation, type StoryboardTier } from '../_lib/storyboard-templates';
import type { DestinationProps } from './StoryboardDestination.client';
import { StoryboardModelPicker } from './StoryboardDestination.client';
import s from './storyboard-desk.module.css';
import v from './storyboard-scene.module.css';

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
    uploading: boolean;
    field: EngineInputField;
    engine: EngineCaps;
    assets: Record<string, (AssetSlotAttachment | null)[]>;
    onFile: (field: EngineInputField, file: File, slotIndex?: number) => void | Promise<void>;
    onRemove: (field: EngineInputField, index: number) => void;
    onOpenLibrary: (field: EngineInputField, slotIndex?: number) => void;
    onError: (message: string) => void;
  };
  output: {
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
    onGenerate: (script?: StoryboardScript) => void;
  };
};


export function StoryboardBuilderPanel({ copy, destination, output, submission, overCapacity,
  script, planner, rates, saved, savedActions, planned, estimate }: StoryboardBuilderPanelProps & {
    destination: DestinationProps; script: StoryboardScript; planner: ReactNode; rates: ReactNode;
    saved: boolean; savedActions?: ReactNode; planned: boolean; estimate?: ReactNode;
  }) {
  const tiers = { hd: copy.hdTier, '4k': copy.fourKTier, ultra: copy.ultraTier };
  return <div className={s.form}>
    {planner}
    <div className={v.actions} data-sticky-quote>
      <div className={v.options}>
        <StoryboardModelPicker {...destination} waiting={submission.running} scene/>
        {!saved && <label className={v.quality}>
          <span aria-hidden>{tiers[output.storyboardTier]}<ChevronDown size={14}/></span>
          <select aria-label={copy.tierLabel} value={output.storyboardTier} disabled={submission.running}
            onChange={event => output.onTierChange(event.currentTarget.value as StoryboardTier)}>
            {STORYBOARD_TIER_OPTIONS.map(tier => <option key={tier} value={tier}>
              {tiers[tier]}{!overCapacity && output.tierPriceLabels[tier] !== '...' ? ' · ' + output.tierPriceLabels[tier] : ''}
            </option>)}
          </select>
        </label>}
      </div>
      {rates}
      {estimate}
      {overCapacity && <p className={s.warning} role="status">{copy.continuationRef}</p>}
      {saved ? savedActions : planned && <button type="button" disabled={!submission.canRun} onClick={() => submission.onGenerate(script)}
        className={s.primary} data-create-storyboard>
        {submission.running ? copy.creatingPair : <>
          <span className={s.createLabel}>{copy.createPair}</span>
          <span className={s.createUnchanged}>{copy.createUnchanged}</span>
        </>}
        {!overCapacity && !submission.priceUnavailable && submission.activePrice !== '...' ? <span>· {submission.activePrice}</span> : null}
        {submission.running ? <Loader2 className="animate-spin" size={16} /> : <ArrowRight size={16}/>}
      </button>}
    </div>
  </div>;
}
