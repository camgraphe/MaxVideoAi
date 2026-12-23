import type { GridCount } from './storyboard-grid';

/** Panel numbers are one based, just like the editor and prompt. */
export type StoryboardOperation =
  | { kind: 'edit'; parentJobId: string; panels?: number[]; render?: 'selection' }
  | { kind: 'continue'; parentJobId: string };

export type StoryboardSequence = {
  rootJobId: string;
  number: number;
  startSec: number;
  previousJobId?: string;
  revisesJobId?: string;
  panels?: number[];
};

export function validBoardJobId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,199}$/.test(value);
}

export function validStoryboardPanels(value: unknown, count: GridCount = 8): value is number[] {
  return Array.isArray(value) && value.length > 0 && value.length <= count &&
    value.every((n, i) => Number.isInteger(n) && n >= 1 && n <= count && (i === 0 || n > value[i - 1]));
}

/** Only project links and ordinal positions. Never copy a job snapshot to a browser. */
export function readStoryboardSequence(value: unknown): StoryboardSequence | undefined {
  if (!value || typeof value !== 'object') return;
  const row = value as StoryboardSequence;
  if (!validBoardJobId(row.rootJobId) || !Number.isSafeInteger(row.number) || row.number < 1 ||
      !Number.isSafeInteger(row.startSec) || row.startSec < 0 ||
      (row.number > 1 && (!validBoardJobId(row.previousJobId) || row.startSec === 0)) ||
      (row.number === 1 && (row.startSec !== 0 || row.previousJobId !== undefined))) return;
  return {
    rootJobId: row.rootJobId, number: row.number, startSec: row.startSec,
    ...(validBoardJobId(row.previousJobId) ? { previousJobId: row.previousJobId } : {}),
    ...(validBoardJobId(row.revisesJobId) ? { revisesJobId: row.revisesJobId } : {}),
    ...(validStoryboardPanels(row.panels) ? { panels: [...row.panels] } : {}),
  };
}

/** A revision occupies the same time range. A continuation starts at the exact end of its parent. */
export function linkedStoryboardSequence(operation: StoryboardOperation, durationSec: number, previous?: StoryboardSequence): StoryboardSequence {
  const parent = previous ?? { rootJobId: operation.parentJobId, number: 1, startSec: 0 };
  return operation.kind === 'continue'
    ? { rootJobId: parent.rootJobId, number: parent.number + 1, startSec: parent.startSec + durationSec, previousJobId: operation.parentJobId }
    : {
      rootJobId: parent.rootJobId, number: parent.number, startSec: parent.startSec, revisesJobId: operation.parentJobId,
      ...(parent.previousJobId ? { previousJobId: parent.previousJobId } : {}),
      ...(operation.panels ? { panels: operation.panels } : {}),
    };
}
