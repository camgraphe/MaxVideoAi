import { isStoryboardDuration, shotTimingLine } from '@/lib/storyboard-timing';
import { isGridCount, storyboardGrid, VISUAL_BOARD_MARKER, visualBoardOrder } from '@/lib/storyboard-grid';
import type { StoryboardGeneratorHandoffDraft } from '@/lib/storyboard-generator-handoff';

// A selected board and its prompt are a pair. Unsaved fields in the builder
// belong to the next board, including when a historical board has no metadata.
export function storyboardSnapshot(draft: StoryboardGeneratorHandoffDraft | null | undefined, portrait: boolean, sheetAspect = draft?.sheetAspect) {
  return {
    sheetAspect,
    structured: Boolean(draft?.frameCount && isGridCount(draft.frameCount) && isStoryboardDuration(draft.durationSec)),
    sequence: draft?.sequence,
    script: draft?.script,
    scriptVersion: draft?.scriptVersion ?? 0,
    layout: draft?.layout ?? 'annotated' as const,
    subject: draft?.subject ?? '',
    action: draft?.action ?? '',
    dialogue: draft?.dialogue ?? '',
    directions: draft?.directions ?? [],
    plannedFraming: draft?.plannedFraming,
    soundByShot: draft?.soundByShot,
    cuts: draft?.cuts,
    revision: draft?.revision,
    durationSec: draft?.durationSec ?? 10,
    frameCount: draft?.frameCount ?? 6,
    orientation: draft?.orientation ?? (portrait ? 'portrait' as const : 'landscape' as const),
  };
}

export type ShotEdits = Record<number, string>;
export type StoryboardRetouch = { instruction: string; panels?: number[]; edits?: ShotEdits };

/** Only the visible selection participates. A hidden or unselected edit never becomes a prompt field. */
export function selectedShotEdits(panels?: number[], edits?: ShotEdits): ShotEdits {
  const values: ShotEdits = {};
  for (const index of panels ?? []) {
    const direction = edits?.[index]?.trim().replace(/\s+/g, ' ').slice(0, 150);
    if (direction) values[index] = direction;
  }
  return values;
}

export function canApplyStoryboardEdit(edit: string, panels?: number[], edits?: ShotEdits): boolean {
  if (panels && !panels.length) return false;
  return Boolean(edit.trim() || panels?.every(index => edits?.[index]?.trim()));
}

export function storyboardRevisionPrompt(board: ReturnType<typeof storyboardSnapshot>, edit: string,
  panels?: number[], edits?: ShotEdits, wideLabel?: string): string {
  const selected = selectedShotEdits(panels, edits);
  if (wideLabel) {
    for (const n of panels ?? []) {
      // Replace a known shot-size label only. Preserve authored actions,
      // camera movement, line breaks in speech and the user's full wording.
      const current = selected[n] || board.directions[n - 1] || board.plannedFraming?.[n - 1] || '';
      const action = current.replace(/^(?:Insert|Close-up|Gros plan|Primer plano|Detail|Detalle|Détail|Wide shot|Plan large|Plano general) — /i, '');
      const framed = action ? `${wideLabel} — ${action}` : wideLabel;
      // Long directions remain intact. The shared camera request still
      // identifies exactly which frames must change in the video prompt.
      if (framed.length <= 150) selected[n] = framed;
    }
  }
  const updated = Object.keys(selected);
  const directions = Array.from({ length: Math.min(8, board.frameCount) },
    (_, i) => selected[i + 1] ?? board.directions[i] ?? '');
  const instruction = [
    edit.trim().replace(/\s+/g, ' ').slice(0, 1200),
    updated.length && `Use the new shot directions for shots ${updated.join(', ')} in place of earlier actions.`,
  ].filter(Boolean).join(' ');
  const grid = isGridCount(board.frameCount) ? storyboardGrid(board.frameCount, board.orientation === 'portrait', board.sheetAspect) : undefined;
  const targets = panels?.map(number => {
    const cell = grid?.cells[number - 1];
    return cell ? `panel ${number} (row ${cell.y + 1}, column ${cell.x + 1})` : '';
  }).filter(Boolean).join(', ');
  return [
    `Edit the attached storyboard reference image for a ${board.durationSec}s AI video.`,
    board.orientation === 'portrait' ? 'Format: Portrait 9:16.' : 'Format: Landscape 16:9.',
    `Use ${board.frameCount} clearly separated panels. Preserve the existing layout, notes, cast, and visual style unless the edit requests a change.`,
    board.layout === 'visual' && VISUAL_BOARD_MARKER,
    board.layout === 'visual' && 'Retain the original shot scale, visible setting and room for movement unless the requested edit changes them.',
    board.layout === 'visual' && isGridCount(board.frameCount) && visualBoardOrder(board.frameCount, board.orientation === 'portrait', board.sheetAspect),
    isGridCount(board.frameCount) && shotTimingLine(board.frameCount, board.durationSec, board.cuts),
    board.subject && `Subject: ${board.subject}.`,
    board.action && `Action: ${board.action}.`,
    board.dialogue && `Dialogue/audio direction: ${board.dialogue.replace(/\s+/g, ' ')}.`,
    ...(board.soundByShot ?? []).map((cue, i) => cue && `Shot ${i + 1} sound: ${cue.replace(/\s+/g, ' ')}`),
    board.revision && `Earlier changes already present: ${board.revision.slice(0, 1000)}`,
    ...(board.plannedFraming ?? []).map((framing, i) => !selected[i + 1] && framing && `Shot ${i + 1} framing: ${framing}`),
    ...directions.map((direction, i) => direction && `Shot ${i + 1} direction: ${direction}`),
    targets && `Only replace ${targets}. Preserve all unselected panels, including their framing and annotations. Deliver a complete sheet of identical dimensions.`,
    `Edit request: ${targets ? 'Only shots ' + panels?.join(', ') + '. ' : ''}${instruction}`,
    board.layout === 'visual'
      ? 'Apply the edit to the intended shots. Keep all frames and gutters in place, without captions, shot numbers or text.'
      : 'Apply the edit to the relevant panels and their metadata. Preserve everything else.',
  ].filter(Boolean).join('\n');
}
