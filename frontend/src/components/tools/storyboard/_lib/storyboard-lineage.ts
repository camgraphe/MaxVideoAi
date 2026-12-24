import type { StoryboardIllustration } from '@/lib/storyboard-sample-sheet';
import { validBoardJobId, type StoryboardSequence } from '@/lib/storyboard-sequence';
import { isGridCount, type GridCount } from '@/lib/storyboard-grid';
import { isStoryboardDuration, storyboardCuts, validStoryboardTiming } from '@/lib/storyboard-timing';
import type { storyboardSnapshot } from './storyboard-revision';
import type { StoryboardRecentOutput } from '../_hooks/useStoryboardRecentOutputs';

/** Resolve only the immediate chain for a planned film. Never search the
 * entire gallery or substitute a newer revision of the same root. */
export function missingFilmParent(jobId: string | null, sequence: StoryboardSequence | undefined, outputs: StoryboardRecentOutput[]) {
  if (!validBoardJobId(jobId) || !sequence || ![2,3].includes(sequence.number) || !validBoardJobId(sequence.rootJobId)) return;
  const seen = new Set([jobId]);
  let previous = sequence.previousJobId;
  for (let number = sequence.number - 1; number >= 1; number--) {
    if (!validBoardJobId(previous) || seen.has(previous)) break;
    seen.add(previous);
    const parent = outputs.find(row => row.jobId === previous);
    if (!parent) return previous;
    const link = parent.storyboard?.sequence;
    if (!link || link.number !== number || link.rootJobId !== sequence.rootJobId) break;
    previous = link.previousJobId;
  }
}

export type SceneBoard = {
  illustration?: StoryboardIllustration;
  jobId: string;
  number: number;
  start: number;
  end: number;
  src: string;
  preview?: string;
  sheetAspect?: number;
  previous?: string;
  count: GridCount;
  portrait: boolean;
  visual: boolean;
  directions: string[];
  cuts: number[];
};

type Version = Pick<StoryboardRecentOutput, 'url' | 'storyboard'> & {
  jobId: string;
  thumbUrl?: string | null;
  previewUrl?: string | null;
  width?: number | null;
  height?: number | null;
};

function sceneBoard(input: Version, reviewedCuts?: number[]): SceneBoard | undefined {
  const board = input.storyboard;
  const count = board?.frameCount;
  if (!board || !count || !isGridCount(count) || !isStoryboardDuration(board.durationSec)) return;
  const cuts = reviewedCuts ?? board.script?.cuts;
  if (cuts && !validStoryboardTiming(count, cuts)) return;
  const duration = cuts?.at(-1) ?? board.durationSec;
  const start = board.sequence?.startSec ?? 0;
  return {
    jobId: input.jobId, number: board.sequence?.number ?? 1, start, end: start + duration,
    src: input.url, preview: input.thumbUrl || input.previewUrl || undefined, previous: board.sequence?.previousJobId,
    sheetAspect: input.width && input.height ? input.width / input.height : board.sheetAspect,
    count, portrait: board.orientation === 'portrait', visual: board.layout === 'visual',
    directions: board.directions ?? [], cuts: storyboardCuts(count, duration, cuts ?? board.cuts),
  };
}

/** Follow actual parent IDs. A newer revision or another branch of the same root cannot replace a chosen shot. */
export function storyboardLineage(
  jobId: string | null, current: ReturnType<typeof storyboardSnapshot>, image: Pick<Version, 'url' | 'thumbUrl' | 'width' | 'height'>,
  outputs: StoryboardRecentOutput[], reviewed: (jobId: string) => number[] | undefined,
) {
  const versions: SceneBoard[] = [];
  if (!jobId || !current.structured) return versions;
  let board = sceneBoard({ ...image, jobId, storyboard: current }, reviewed(jobId));
  const root = current.sequence?.rootJobId ?? jobId;
  const sources = new Map(outputs.map(item => [item.jobId, item]));
  const seen = new Set([jobId]);
  while (board) {
    versions.push(board);
    if (!board.previous) break;
    const source = sources.get(board.previous);
    if (!source?.jobId || seen.has(source.jobId) || (source.storyboard?.sequence?.rootJobId ?? source.jobId) !== root) break;
    seen.add(source.jobId);
    const parent = sceneBoard({ ...source, jobId: source.jobId }, reviewed(source.jobId));
    if (!parent || parent.number !== board.number - 1) break;
    // A saved or locally retimed script deliberately supersedes the
    // immutable generation clock. Legacy rows still need matching clocks.
    if (parent.end !== board.start && !source.storyboard?.script && !reviewed(source.jobId)) break;
    board = parent;
  }
  versions.reverse();
  if (versions[0]?.number === 1 && versions[0].start === 0) {
    for (let i = 1; i < versions.length; i++) {
      const row = versions[i];
      row.start = versions[i - 1].end;
      row.end = row.start + row.cuts.at(-1)!;
    }
  }
  return versions;
}

export function storyboardPlayback(boards: readonly SceneBoard[]) {
  if (boards.length < 2 || boards[0].number !== 1 || boards[0].start !== 0 ||
    boards.some((b, i) => !b.visual || (i > 0 && (b.previous !== boards[i - 1].jobId || b.start !== boards[i - 1].end)))) return;
  // Add absolute times in integer tenths to avoid cumulative display drift.
  const cuts = [0];
  const frames = boards.flatMap(board => board.cuts.slice(1).map((end, index) => {
    cuts.push((board.start * 10 + Math.round(end * 10)) / 10);
    return { board, index };
  }));
  return { frames, cuts, durationSec: cuts[cuts.length - 1] };
}
