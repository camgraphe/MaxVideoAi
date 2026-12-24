import type { StoryboardContext } from '@/lib/prompt-assistance/storyboard';
import { storyboardImageRef } from '@/lib/storyboard-reference-identity';
import { cueText } from '@/lib/storyboard-script';
import type { useStoryboardBrief } from '../_hooks/useStoryboardBrief';
import type { StoryboardRecentOutput } from '../_hooks/useStoryboardRecentOutputs';
import type { useStoryboardReview } from '../_hooks/useStoryboardReview';
import type { SceneBoard } from './storyboard-lineage';
import type { StoryboardMiloOptions } from './storyboard-milo';

type LinkedBoards = NonNullable<NonNullable<StoryboardContext['editor']>['linkedBoards']>;

/** Send only the active branch. A preceding sheet already attached for the
 * next image keeps slot 0. Extra context is only for the conversation and
 * never increases a board's generation price or the number of input slots. */
export function storyboardContinuity({ scene, boards, outputs, review, milo, saved, demo, previous }: {
  scene: StoryboardContext;
  boards: SceneBoard[];
  outputs: StoryboardRecentOutput[];
  review: ReturnType<typeof useStoryboardReview>;
  milo: StoryboardMiloOptions;
  saved: boolean;
  demo?: ReturnType<typeof useStoryboardBrief>;
  previous?: StoryboardRecentOutput | null;
}) {
  const inputs = saved ? [{ ref:milo.boardRef, board:true }, ...milo.inputs] : [...milo.inputs];
  // Next board can be opened before the new image reaches the library.
  // Recover its owned identity without replacing the reviewed script or
  // changing the position of any other reference attached in the meantime.
  if (!saved && previous?.jobId && inputs[0] && !inputs[0].ref) {
    const source = outputs.find(row => row.jobId === previous.jobId);
    const ref = storyboardImageRef(source?.ref, previous.jobId);
    if (ref) inputs[0] = { ...inputs[0], ref };
  }
  const linkedBoards: LinkedBoards = [];
  const active = scene.board ?? 1;
  for (const row of boards.filter(b => b.number !== active).slice(-2)) {
    const source = row.jobId === previous?.jobId ? previous : outputs.find(o => o.jobId === row.jobId);
    const script = source?.storyboard?.script;
    const cues = demo ? demo.samplePages[row.number - 1]?.cues?.[6] : review.forBoard(row.jobId)?.cues ?? script?.cues;
    const inherited = script?.inherited ?? source?.storyboard?.soundByShot;
    const sound = Array.from({ length:row.count }, (_, i) =>
      (cues?.[i] ? cueText(cues[i]) : inherited?.[i] ?? '').slice(0, 500));
    let slot: number | undefined;
    if (!row.illustration) {
      const current = previous?.jobId === row.jobId;
      const ref = storyboardImageRef(current ? inputs[0]?.ref : source?.ref, row.jobId);
      if (ref) slot = current ? 0 : inputs.length;
      // Retain a missing slot for the existing text-only notice. Never
      // construct a job output ID from an image URL or a job ID alone.
      if (!current) inputs.push({ ref, board:true });
    }
    linkedBoards.push({
      number:row.number, firstSecond:row.start, aspectRatio:row.portrait ? '9:16' : '16:9', cuts:row.cuts,
      directions:Array.from({ length:row.count }, (_, i) => row.directions[i]?.slice(0,150) ?? ''),
      ...(sound.some(Boolean) && { sound }),
      ...(slot !== undefined && { slot }),
      ...(row.illustration && { illustration:row.illustration }),
    });
  }
  return { inputs, linkedBoards:linkedBoards.length ? linkedBoards : undefined };
}
