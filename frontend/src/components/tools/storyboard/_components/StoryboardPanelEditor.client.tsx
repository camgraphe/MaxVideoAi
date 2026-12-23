'use client';

import { useState } from 'react';
import { ArrowRight, Pencil } from 'lucide-react';
import { canApplyStoryboardEdit, selectedShotEdits, type ShotEdits, type storyboardSnapshot } from '../_lib/storyboard-revision';
import { StoryboardPlanAssistant } from './StoryboardPlanAssistant.client';
import { getStoryboardEditOutputConfig } from '../_lib/storyboard-templates';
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
  onToggle: (index: number) => void;
  allowSelection: boolean;
  running: boolean;
  instruction: string;
  price: string;
  separatePrice: string | null;
  pricingReady: boolean;
  onInstruction: (value: string) => void;
  onVideo: () => void;
  onApply: (panels?: number[], cuts?: number[], edits?: ShotEdits) => void;
};

export function StoryboardPanelEditor({ image, board, audio, selection, onSelect, onToggle, running, allowSelection,
  instruction, price, separatePrice, pricingReady, onInstruction, onApply, onVideo }: Props) {
  const { copy, milo, scene, script } = audio;
  const [writing, setWriting] = useState(false);
  const { panels: selected, edits } = selection;
  const whole = selection.whole || !allowSelection;
  const panels = whole ? undefined : selected;
  const changes = selectedShotEdits(panels, edits);
  const kept = whole ? 0 : scene.count - selected.length;
  const single = !whole && selected.length === 1;
  const shared = !whole && (selected.length > 1 || Boolean(instruction));
  const label = whole ? copy.editSheet : selected.length === 1 ? copy.editOne + ' ' + shotNumber(selected[0])
    : selected.length ? copy.editCount.replace('{count}', String(selected.length)) : copy.editAction;
  const directions = Array.from({ length: scene.count }, (_, i) =>
    changes[i + 1] || board.directions[i] || board.plannedFraming?.[i]?.slice(0, 150) || '');
  const valid = canApplyStoryboardEdit(instruction, panels, changes);
  const update = (patch: Partial<ShotSelection>) => onSelect({ ...selection, ...patch });
  return <fieldset disabled={running} className={s.form}>
    <div className={s.scroller}>
      <div className={s.heading}>
        <h2>{copy.editShots}</h2>
        {!whole && <div className={s.actions}>
          <button type="button" className={s.inline} onClick={() => update({ panels: directions.map((_, i) => i + 1).filter(n => !selected.includes(n)) })}>{copy.invert}</button>
          <button type="button" className={s.inline} onClick={() => update({ panels: [] })}>{copy.clearSelection}</button>
        </div>}
      </div>
      {!whole && <>
        <div className={s.numbers} role="group" aria-label={copy.changeShots}>
          {directions.map((_, i) => <button key={i} type="button" aria-pressed={selected.includes(i + 1)}
            aria-label={copy.shotLabel + ' ' + (i + 1)} onClick={() => onToggle(i)}>{shotNumber(i + 1)}</button>)}
        </div>
        <div className={s.help} aria-live="polite">
          <strong>{selected.length ? copy.selectedShots + ' · ' + selected.join(', ') : copy.firstSelection}</strong>
          {single && <p>{copy.addSelected}</p>}
        </div>
      </>}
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
        <StoryboardPlanAssistant key={selected.join(',')} copy={copy} disabled={running}
          scene={{ ...scene, notes: instruction, editShots: selected }} directions={directions}
          milo={{ ...milo, inputs: [{ ref: milo.boardRef }], config: getStoryboardEditOutputConfig(image),
            onPlanBlocked: setWriting, onDirections(next) {
              const updated = { ...edits };
              selected.forEach(n => { if (next[n - 1] !== directions[n - 1]) updated[n] = next[n - 1]; });
              update({ edits: updated });
            } }} />
        {selected.map(n =>
          <label key={n} className={s.group}>
            <strong>{copy.shotLabel} {shotNumber(n)} <small> · {shotTime(script.cuts, n - 1)}</small></strong>
            {single && <span>{copy.changeOne}</span>}
            <span className={s.shotEdit}>
              <span>
                <StoryboardFrame count={scene.count} index={n - 1} portrait={scene.orientation === 'portrait'}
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
    <div className={s.footer}>
      {!valid && Boolean(instruction || Object.keys(changes).length) && <p role="status" className={s.help}>{copy.missingEdit}</p>}
      {audio.open && !valid && !instruction && !Object.keys(changes).length ?
        <button type="button" className={s.primary} onClick={onVideo}>{copy.openPrompt}<ArrowRight size={17}/></button> : <>
      <p className={s.help}>{whole ? copy.originalKept : separatePrice ?
        copy.separatePrice.replace('{count}', String(selected.length)).replace('{total}', separatePrice) : single ? copy.freeChanges : copy.onePrice}</p>
      <button type="button" className={s.primary} disabled={!valid || writing || running || !pricingReady}
        onClick={() => onApply(panels, script.cuts, changes)}>
        <Pencil size={16}/> {running ? copy.generating : label} {pricingReady && '· ' + price}
      </button>
      </>}
    </div>
  </fieldset>;
}
