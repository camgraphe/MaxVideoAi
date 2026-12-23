import { isGridCount, type GridCount } from '@/lib/storyboard-grid';
import { storyboardCuts } from '@/lib/storyboard-timing';
import type { storyboardSnapshot } from './storyboard-revision';
import type { StoryboardRecentOutput } from '../_hooks/useStoryboardRecentOutputs';

export type SceneBoard = {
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
  const duration = board?.durationSec;
  if (!count || !duration || !isGridCount(count) || ![6, 10, 15].includes(duration)) return;
  const start = board.sequence?.startSec ?? 0;
  return {
    jobId: input.jobId, number: board.sequence?.number ?? 1, start, end: start + duration,
    src: input.url, preview: input.thumbUrl || input.previewUrl || undefined, previous: board.sequence?.previousJobId,
    sheetAspect: input.width && input.height ? input.width / input.height : undefined,
    count, portrait: board.orientation === 'portrait', visual: board.layout === 'visual',
    directions: board.directions ?? [], cuts: storyboardCuts(count, duration, reviewedCuts ?? board.cuts),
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
  const sources = new Map(outputs.map(item => [item.jobId, item]));
  while (board) {
    versions.push(board);
    if (!board.previous) break;
    const source = sources.get(board.previous);
    if (!source?.jobId) break;
    const parent = sceneBoard({ ...source, jobId: source.jobId }, reviewed(source.jobId));
    if (parent?.end !== board.start || parent.number !== board.number - 1) break;
    board = parent;
  }
  return versions.reverse();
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
