/* eslint-disable @next/next/no-img-element */
'use client';

import { useCallback, useRef, useState } from 'react';
import { ArrowUpRight, Check, ImagePlus, Loader2, Pencil, X } from 'lucide-react';
import { canApplyStoryboardEdit, selectedShotEdits, type ShotEdits } from '../_lib/storyboard-revision';
import { StoryboardPlanAssistant } from './StoryboardPlanAssistant.client';
import type { StoryboardMiloOptions } from '../_lib/storyboard-milo';
import type { storyboardSnapshot } from '../_lib/storyboard-revision';
import { getStoryboardEditOutputConfig } from '../_lib/storyboard-templates';
import { StoryboardFrame } from './StoryboardViewer.client';
import { isGridCount, storyboardGrid } from '@/lib/storyboard-grid';
import { shotTime } from '@/lib/storyboard-timing';
import { Button } from '@/components/ui/Button';
import type { StoryboardGeneratedImage } from '../_lib/storyboard-kling-first-frame-storage';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';

type Props = {
  copy: StoryboardCopy;
  image: StoryboardGeneratedImage;
  frameCount: number;
  board: ReturnType<typeof storyboardSnapshot>;
  milo: StoryboardMiloOptions;
  portrait: boolean;
  cuts?: number[];
  running: boolean;
  instruction: string;
  price: string;
  pricingReady: boolean;
  unavailable: boolean;
  retry: () => void;
  onInstruction: (value: string) => void;
  onApply: (panels?: number[], cuts?: number[], edits?: ShotEdits) => void;
  onContinue?: () => void;
};

export function StoryboardPanelEditor({ copy, image, frameCount, portrait, cuts, board, milo, running,
  instruction, price, pricingReady, unavailable, retry, onInstruction, onApply, onContinue }: Props) {
  const [editing, setEditing] = useState(false);
  const [edits, setEdits] = useState<ShotEdits>({});
  const [writing, setWriting] = useState(false);
  const fields = useRef<HTMLDetailsElement>(null);
  const { onPlanBlocked } = milo;
  const blockEdit = useCallback((value: boolean) => {
    setWriting(value);
    onPlanBlocked(value);
  }, [onPlanBlocked]);
  const [whole, setWhole] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const grid = onContinue && isGridCount(frameCount) ? storyboardGrid(frameCount, portrait) : null;
  const choosing = editing && !whole && grid;
  const panels = choosing ? selected : undefined;
  const changes = selectedShotEdits(panels, edits);
  const directions = Array.from({ length: Math.min(frameCount, 8) }, (_, i) =>
    changes[i + 1] || board.directions[i] || board.plannedFraming?.[i]?.slice(0, 150) || '');
  const valid = canApplyStoryboardEdit(instruction, panels, changes);
  const change = (n: number) => {
    setSelected(current => current.includes(n) ? current.filter(i => i !== n) : [...current, n].sort((a,b) => a - b));
  };
  return <section className="space-y-3">
    <div className={`relative mx-auto overflow-hidden rounded-xl bg-surface ${portrait ? 'max-w-[34dvh]' : ''}`}>
      <a href={image.url} target="_blank" rel="noopener noreferrer" aria-label={copy.enlarge} className="block" tabIndex={choosing ? -1 : 0}>
        <img src={image.url} width={image.width ?? undefined} height={image.height ?? undefined} alt={copy.outputTitle} className="block h-auto w-full" />
      </a>
      {choosing && <div className="absolute inset-0 grid" role="group" aria-label={copy.changeShots}
        style={{ gridTemplateColumns: `repeat(${choosing.columns}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${choosing.rows}, minmax(0, 1fr))` }}>
        {choosing.cells.map((_, i) => <button key={i} type="button" disabled={running} aria-pressed={selected.includes(i + 1)}
          aria-label={`${copy.shotLabel} ${i + 1}${cuts ? ' · ' + shotTime(cuts, i) : ''}`} onClick={() => change(i + 1)}
          className="group relative min-w-0 bg-black/45 shadow-[inset_0_0_0_1px_#ffffff70] hover:bg-black/15 focus-visible:outline focus-visible:-outline-offset-4 focus-visible:outline-white aria-pressed:bg-transparent aria-pressed:shadow-[inset_0_0_0_3px_var(--brand)]">
          <span className="absolute left-1 top-1 inline-flex items-center gap-1 rounded bg-black/80 px-1.5 py-1 text-[11px] font-semibold tabular-nums text-white group-aria-pressed:bg-white group-aria-pressed:text-black sm:left-2 sm:top-2 sm:text-xs">
            {selected.includes(i + 1) && <Check size={14} aria-hidden />}{String(i + 1).padStart(2, '0')}
          </span>
        </button>)}
      </div>}
      {running && <div role="status" className="absolute inset-0 flex items-center justify-center gap-2 bg-black/55 text-sm text-white">
        <Loader2 className="size-5 animate-spin" />{copy.generating}
      </div>}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" aria-expanded={editing} disabled={running} onClick={() => setEditing(!editing)}>
        {editing ? <X size={16}/> : <Pencil size={16} />}{editing ? copy.close : grid ? copy.editShots : copy.editBoard}
      </Button>
      {onContinue && !editing && <Button type="button" variant="outline" disabled={running} onClick={onContinue}>
        <ImagePlus size={16}/>{copy.nextBoard}
      </Button>}
      {choosing && <a href={image.url} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-1 text-xs font-medium">
        {copy.enlarge}<ArrowUpRight size={14} />
      </a>}
    </div>
    {editing && <fieldset className="min-w-0 space-y-3 rounded-xl border border-border bg-surface p-3 sm:p-4" disabled={running}>
      {grid && <div className="flex flex-wrap items-center gap-2">
        {[false, true].map(value => <button type="button" key={String(value)} className="min-h-10 rounded-lg border border-border px-3 text-xs font-semibold aria-pressed:bg-text-primary aria-pressed:text-bg"
          aria-pressed={whole === value} onClick={() => setWhole(value)}>{value ? copy.editBoard : copy.changeShots}</button>)}
      </div>}
      {choosing && <>
        <p className="text-sm leading-5 text-text-secondary">{copy.editChoice}</p>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <strong aria-live="polite">{copy.selectedShots} · {selected.join(', ') || '—'}</strong>
          <button type="button" onClick={() => setSelected(choosing.cells.map((_, i) => i + 1).filter(n => !selected.includes(n)))} className="min-h-10 underline underline-offset-2">{copy.invert}</button>
          <button type="button" onClick={() => setSelected([])} className="min-h-10 underline underline-offset-2">{copy.clearSelection}</button>
        </div>
      </>}
      <textarea className="block w-full resize-y rounded-xl border border-border bg-bg p-3 text-sm text-text-primary"
        value={instruction} maxLength={1200} aria-label={copy.editLabel} rows={3}
        onChange={event => onInstruction(event.currentTarget.value)}
        placeholder={choosing ? copy.editPanelExample : copy.editPlaceholder} />
      {choosing && isGridCount(frameCount) && selected.length > 0 && (
        <div className="space-y-2">
        {cuts && <StoryboardPlanAssistant key={selected.join(',')} copy={copy} disabled={running}
          scene={{ count: frameCount, cuts, editShots: selected, layout: board.layout,
            orientation: board.orientation, board: board.sequence?.number ?? 1, notes: instruction,
            scene: board.subject.slice(0, 2200), action: board.action.slice(0, 2600), dialogue: board.dialogue.slice(0, 3000) }}
          directions={directions}
          milo={{ ...milo, inputs: [{ ref: milo.boardRef }], config: getStoryboardEditOutputConfig(image),
            onPlanBlocked: blockEdit, onDirections(next) {
              const updated = { ...edits };
              selected.forEach(n => { if (next[n - 1] !== directions[n - 1]) updated[n] = next[n - 1]; });
              setEdits(updated);
              if (fields.current) fields.current.open = true;
            } }} />}
        <details ref={fields} className="rounded-lg border border-border bg-bg p-3">
          <summary className="cursor-pointer text-sm font-semibold">{copy.perShotEdit}{Object.keys(changes).length > 0 && ' · ' + Object.keys(changes).length}</summary>
          <p className="mt-2 text-xs leading-5 text-text-secondary">{copy.perShotEditHelp}</p>
          <div className="mt-2 space-y-3">
            {selected.map(n => (
              <label key={n} className="flex items-center gap-3">
                {image.width && image.height ? (
                  <span className={`relative block shrink-0 overflow-hidden rounded-md ${portrait ? 'w-10' : 'w-16 sm:w-24'}`}
                    style={{ aspectRatio: image.width / image.height * choosing.rows / choosing.columns }}>
                    <StoryboardFrame src={image.url} label="" count={frameCount} portrait={portrait} index={n - 1} />
                  </span>
                ) : null}
                <span className="min-w-0 flex-1 text-xs font-medium tabular-nums">
                  {copy.shotLabel} {n}{cuts && ' · ' + shotTime(cuts, n - 1)}
                  <textarea rows={2} maxLength={150} aria-label={`${copy.newDirection} ${n}`}
                    placeholder={board.directions[n - 1]} value={edits[n] ?? ''}
                    onChange={event => setEdits({ ...edits, [n]: event.currentTarget.value })}
                    className="mt-1 block w-full resize-y rounded-md border border-border bg-surface p-2 text-sm font-normal" />
                </span>
              </label>
            ))}
          </div>
          {!valid && <p role="status" className="mt-2 text-xs">{copy.missingEdit}</p>}
        </details>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {choosing && <p className="max-w-md text-xs leading-5 text-text-secondary">{copy.keepOthers}</p>}
        {unavailable ? <button type="button" className="min-h-10 text-sm underline" onClick={retry}>{copy.retryPrice}</button> :
          <Button type="button" variant="primary" disabled={!valid || writing || running || !pricingReady}
            onClick={() => onApply(panels, cuts, changes)}>
            <Pencil size={16} />{copy.editAction} · {price}
          </Button>}
      </div>
    </fieldset>}
  </section>;
}
