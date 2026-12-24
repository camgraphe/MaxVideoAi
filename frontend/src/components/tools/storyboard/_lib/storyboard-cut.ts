import type { useStoryboardBrief } from '../_hooks/useStoryboardBrief';
import type { Review } from '../_hooks/useStoryboardReview';
import { buildStoryboardGeneratorPrompt, resolveStoryboardGeneratorAudioEnabled } from '@/lib/storyboard-generator-handoff';
import { storyboardHasNativeSound, storyboardVideoResolution, STORYBOARD_OPENING_DESTINATION, type StoryboardPreset } from '@/lib/storyboard-destinations';
import { isGridCount } from '@/lib/storyboard-grid';
import { scriptFields, type StoryboardScript } from '@/lib/storyboard-script';
import { storyboardCuts } from '@/lib/storyboard-timing';
import { reviewStoryboardPrompt } from './storyboard-review';
import type { storyboardSnapshot } from './storyboard-revision';
import type { StoryboardShotPlan } from './storyboard-shot-plan';

type Snapshot = ReturnType<typeof storyboardSnapshot>;
type Brief = ReturnType<typeof useStoryboardBrief>;

export function draftScript(brief: Brief, plan: StoryboardShotPlan): StoryboardScript {
  const inherited = plan.shots.map(shot => shot.dialogueBeat ?? '');
  return {
    ...(brief.plannedBoards && { plannedBoards: brief.plannedBoards }),
    name: brief.name, cuts: brief.cuts, cues: brief.cues, generateAudio: brief.generateAudio,
    ...(brief.prompt.dialogue && { dialogue: brief.prompt.dialogue, inherited }),
  };
}

export function scriptForBoard(board: Snapshot, review?: Review): StoryboardScript {
  const count = isGridCount(board.frameCount) ? board.frameCount : 6;
  return {
    ...(board.script ?? {
      dialogue: board.dialogue, inherited: board.soundByShot?.slice(0, count),
    }),
    ...(review?.plannedBoards && { plannedBoards: review.plannedBoards }),
    name: review?.name ?? board.script?.name,
    cuts: storyboardCuts(count, review?.cuts?.at(-1) ?? board.durationSec, review?.cuts ?? board.cuts),
    cues: review?.cues ?? board.script?.cues,
    generateAudio: review?.generateAudio ?? board.script?.generateAudio,
  };
}

type Input = {
  board: Snapshot;
  review?: Review;
  destination: StoryboardPreset;
  script: StoryboardScript;
  openingUrl?: string;
  allowOpeningOnly: boolean;
};

export function storyboardVideoCut({ board, review, destination, script, openingUrl, allowOpeningOnly }: Input) {
  const choice = script.destination ?? script.prompt;
  const firstOnly = Boolean(allowOpeningOnly &&
    (review?.openingOnly ?? choice?.target === STORYBOARD_OPENING_DESTINATION.id));
  const target = firstOnly ? STORYBOARD_OPENING_DESTINATION.id : destination;
  const opening = firstOnly;
  const stored = script.prompt?.target === target ? script.prompt : undefined;
  const attached = firstOnly;
  const fields = scriptFields(script);
  const nativeSound = storyboardHasNativeSound(target);
  const resolution = target === 'universal' ? undefined : storyboardVideoResolution(target, review?.resolution ?? script.destination?.resolution);
  const generateAudio = nativeSound ? undefined : script.generateAudio ?? (fields.soundByShot.some(Boolean)
    ? fields.audioEnabled : resolveStoryboardGeneratorAudioEnabled(target, fields.dialogue));
  const variant = target + (attached ? '/opening' : '');
  const suggested = buildStoryboardGeneratorPrompt({
    ...board, ...fields, targetModel: target, startFrameImageUrl: attached ? openingUrl : undefined,
    exactAudio: Boolean(script.cues?.some(Boolean) || script.inherited?.some(Boolean)),
  });
  // The author's edits to the universal prompt travel with the board. A version
  // written specifically for one model still wins when returning to that model.
  const explicit = review?.prompts?.[variant] ?? (stored?.opening === attached ? stored : undefined);
  const edits = explicit ?? review?.prompts?.[review.latestPrompt ?? 'universal'] ?? script.prompt;
  const { prompt, timingLinked } = reviewStoryboardPrompt(edits, suggested, board.frameCount, !explicit);
  const modified = suggested !== prompt;
  const savedScript: StoryboardScript = {
    ...script, destination: { target, opening: attached, resolution },
    prompt: modified ? { target, opening: attached, base: suggested, text: prompt } : undefined,
  };
  return {
    prompt, modified, variant, suggested, timingLinked, savedScript, attached, opening, firstOnly, target,
    resolution, generateAudio, nativeSound, includesSound: Boolean(fields.dialogue) || fields.soundByShot.some(Boolean),
  };
}
export type StoryboardVideoCut = ReturnType<typeof storyboardVideoCut>;
