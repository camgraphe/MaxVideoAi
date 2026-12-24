'use client';

import { isGridCount, storyboardCellAspect } from '@/lib/storyboard-grid';
import { Pencil, X } from 'lucide-react';
import { canApplyStoryboardEdit, selectedShotEdits, type ShotEdits, type storyboardSnapshot } from '../_lib/storyboard-revision';
import { StoryboardFrame } from './StoryboardViewer.client';
import { StoryboardDialogue, type DialogueProps } from './StoryboardDialogue.client';
import { shotNumber } from './StoryboardTiming.client';
import { shotTime } from '@/lib/storyboard-timing';
import type { StoryboardGeneratedImage } from '../_lib/storyboard-kling-first-frame-storage';
import s from './storyboard-desk.module.css';

export type ShotSelection = { panels: number[]; whole: boolean; edits: ShotEdits };
type Props = {
  image: StoryboardGeneratedImage;
  board: ReturnType<typeof storyboardSnapshot>;
  audio: DialogueProps;
  selection: ShotSelection;
  onSelect: (selection: ShotSelection) => void;

  allowSelection: boolean;
  running: boolean;
  instruction: string;
  onInstruction: (value: string) => void;
  onClose: () => void;
};

export function StoryboardPanelEditor({ image, board, audio, selection, onSelect, running, allowSelection,
  instruction, onInstruction, onClose }: Props) {
  const { copy, script } = audio;
  const count = script.cuts.length - 1;
  if (!isGridCount(count)) return null;
  const portrait = board.orientation === 'portrait';
  const aspectRatio = storyboardCellAspect(count, portrait, board.sheetAspect);
  const { panels: selected, edits } = selection;
  const whole = selection.whole || !allowSelection;
  const panels = whole ? undefined : selected;
  const changes = selectedShotEdits(panels, edits);
  const kept = whole ? 0 : count - selected.length;
  const single = !whole && selected.length === 1;
  const shared = !whole && (selected.length > 1 || Boolean(instruction));
  const directions = Array.from({ length: count }, (_, i) =>
    changes[i + 1] || board.directions[i] || board.plannedFraming?.[i]?.slice(0, 150) || '');
  const update = (patch: Partial<ShotSelection>) => onSelect({ ...selection, ...patch });
  return <fieldset disabled={running} data-shot-context className={s.context}>
    <div className={s.heading}>
      <strong>{whole ? copy.wholeRate : copy.selectedShots + ' · ' + selected.join(', ')}</strong>
      <button type="button" className={s.inline} onClick={onClose} aria-label={copy.clearSelection}>
        <X size={16}/>
      </button>
    </div>
    <div className={s.contextDetails}>
      {allowSelection && <label className={s.check}>
        <input type="checkbox" checked={whole} onChange={event => update({ whole: event.currentTarget.checked })} />
        {copy.editBoard}
      </label>}
      {(shared || whole) && <label className={s.group}>
        <strong>{shared ? copy.changeAll : copy.editLabel}</strong>
        <textarea value={instruction} maxLength={1200} aria-label={copy.editLabel} rows={2}
          onChange={event => onInstruction(event.currentTarget.value)}
          placeholder={!whole ? copy.editPanelExample : copy.editPlaceholder} />
      </label>}
      {!whole && selected.length > 0 && <>
        {selected.map(n =>
          <label key={n} className={s.group}>
            <strong>{copy.shotLabel} {shotNumber(n)} <small> · {shotTime(script.cuts, n - 1)}</small></strong>
            <span className={s.shotEdit} data-portrait={portrait}>
              <span style={{ aspectRatio }}>
                <StoryboardFrame count={count} index={n - 1} portrait={portrait} sheetAspect={board.sheetAspect}
                  src={image.url} label={copy.shotLabel + ' ' + n}/>
              </span>
              <textarea aria-label={copy.newDirection + ' ' + n} rows={single ? 3 : 2}
                placeholder={single ? copy.changeExample : directions[n - 1] || copy.shotPlaceholder}
                maxLength={150} value={edits[n] ?? ''} onChange={event => update({ edits: { ...edits, [n]: event.currentTarget.value } })} />
            </span>
          </label>)}
        <p className={s.help}>{kept === 0 ? copy.originalKept : kept === 1 ? copy.oneShotKept :
          copy.otherShotsKept.replace('{count}', String(kept))}</p>
      </>}
      {allowSelection && <StoryboardDialogue key={audio.index} {...audio} />}
    </div>
  </fieldset>;
}

/** Keep the price and the explicit confirmation in view even with several
 * selected frames and a long conversation above the input. */
export function StoryboardRetouchAction({ audio, selection, running, allowSelection,
  instruction, price, pricingReady, onApply, onClose }: Pick<Props, 'audio' | 'selection' | 'running' | 'allowSelection' | 'instruction' | 'onClose'> & {
    price:string;
    pricingReady:boolean;
    onApply: (panels?: number[], cuts?: number[], edits?: ShotEdits) => void;
  }) {
  const { copy, script } = audio;
  const { panels:selected, edits } = selection;
  const whole = selection.whole || !allowSelection;
  const panels = whole ? undefined : selected;
  const changes = selectedShotEdits(panels, edits);
  const valid = canApplyStoryboardEdit(instruction, panels, changes);
  const label = whole ? copy.editSheet : selected.length === 1 ? copy.editOne + ' ' + shotNumber(selected[0])
    : selected.length ? copy.editCount.replace('{count}', String(selected.length)) : copy.editAction;
  const started = Boolean(instruction.trim() || Object.keys(changes).length);
  if (!started && audio.open) {
    return <button type="button" className={s.outline} disabled={running} onClick={onClose}>{copy.doneEditingShot}</button>;
  }
  return <div className={s.contextAction} data-retouch-action>
    {!valid && started && <p role="status" className={s.help}>{copy.missingEdit}</p>}
    <button type="button" className={s.primary} disabled={!valid || running || !pricingReady}
      onClick={() => onApply(panels, script.cuts, changes)}>
      <Pencil size={16}/> {running ? copy.generating : label} {pricingReady && '· ' + price}
    </button>
  </div>;
}
