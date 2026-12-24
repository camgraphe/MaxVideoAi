import type { StoryboardGeneratorHandoffDraft } from '@/lib/storyboard-generator-handoff';
import { isHappyWanEngineId, HAPPYWAN_MAX_DURATION_SEC, HAPPYWAN_PROMPT_MAX_CHARS } from '@/lib/happywan';
import { storyboardFilmPrompt, type StoryboardFilmSheet } from '@/lib/storyboard-film';
import { storyboardSampleSheet } from '@/lib/storyboard-sample-sheet';
import { storyboardCuts, retimeStoryboardCuts } from '@/lib/storyboard-timing';
import { storyboardSnapshot } from './storyboard-revision';
import { storyboardPlayback, type SceneBoard } from './storyboard-lineage';
import { scriptForBoard, storyboardVideoCut, type StoryboardVideoCut } from './storyboard-cut';
import type { useStoryboardBrief } from '../_hooks/useStoryboardBrief';
import { storyboardDraftKey, type useStoryboardReview } from '../_hooks/useStoryboardReview';
import type { StoryboardRecentOutput } from '../_hooks/useStoryboardRecentOutputs';

type Brief = ReturnType<typeof useStoryboardBrief>;
type Review = ReturnType<typeof useStoryboardReview>;
export type StoryboardFilmPreview = {
  sheets: StoryboardFilmSheet[];
  cuts: number[];
  audio: boolean;
  prompt?: string;
  issue?: 'length' | 'orientation' | 'prompt' | 'size';
  example: boolean;
};

export function sampleLineage(brief: Brief, portrait: boolean) {
  const boards: SceneBoard[] = [];
  let start = 0;
  for (const [i,page] of brief.samplePages.slice(0, brief.plannedBoards ?? 1).entries()) {
    const directions = page.byLength[6] ?? [];
    const rescue = !i && directions[2]?.startsWith(brief.sampleRescueLabel);
    const sample = storyboardSampleSheet(6, portrait, rescue, i === 1 ? 'key' : i === 2 ? 'gate' : undefined);
    const cuts = retimeStoryboardCuts(page.timing?.[6] ?? storyboardCuts(6), page.duration ?? 15);
    const end = start + cuts.at(-1)!;
    boards.push({ illustration:i === 1 ? 'key' : i === 2 ? 'gate' : rescue ? 'rescue' : 'original',
      jobId:sample.id, src:sample.src, number:i + 1, start, end, count:6, cuts, directions,
      sheetAspect:sample.width / sample.height, portrait, visual:true, previous:boards[i - 1]?.jobId });
    start = end;
  }
  return boards;
}

/** Resolve each exact version independently. Old branches and newer edits
 * must never replace a chosen ancestor. A film is optional for any board. */
export function buildStoryboardFilmPreview({ boards, cut, outputs, review, demo, key }: {
  boards: SceneBoard[]; cut: StoryboardVideoCut; outputs: StoryboardRecentOutput[];
  review: Review; demo?: Brief; key: number;
}): StoryboardFilmPreview | undefined {
  if (boards.length < 2 || boards.length > 3) return;
  const playback = storyboardPlayback(boards);
  if (!playback) return;
  const sheets: StoryboardFilmSheet[] = [];
  const parts: { cuts:number[]; portrait:boolean; sheetAspect?:number; prompt:string; suggested:string }[] = [];
  let audio = false;
  const active = demo ? demo.sampleNumber : boards.length;
  const destination = isHappyWanEngineId(cut.target) ? cut.target : 'happywan';
  for (const [i, row] of boards.entries()) {
    const output = !demo && outputs.find(o => o.jobId === row.jobId);
    const page = demo?.samplePages[i];
    const orientation = row.portrait ? 'portrait' : 'landscape';
    const version = page ? storyboardDraftKey(key, 6, orientation, true, row.number) : row.jobId;
    const saved: StoryboardGeneratorHandoffDraft | undefined = page ? {
      layout:'visual', subject:page.subject, action:page.action, orientation, frameCount:6,
      durationSec:row.end - row.start, directions:row.directions,
      script:{ cuts:row.cuts, cues:page.cues?.[6], generateAudio:page.audio, dialogue:page.dialogue },
    } : output ? output.storyboard ?? undefined : undefined;
    if (!saved && row.number !== active) return;
    const board = storyboardSnapshot({ ...saved, frameCount:row.count, layout:'visual', orientation, directions:row.directions,
      cuts:row.cuts, durationSec:row.end - row.start }, row.portrait, row.sheetAspect);
    const edits = review.forBoard(version);
    const current = row.number === active;
    const script = current ? cut.savedScript : scriptForBoard(board, edits);
    const section = current && cut.target === destination ? cut : storyboardVideoCut({
      board, script, review:edits, destination, allowOpeningOnly:false,
    });
    audio ||= Boolean(section.generateAudio ?? section.includesSound);
    parts.push({ cuts:row.cuts, portrait:row.portrait, sheetAspect:row.sheetAspect, prompt:section.prompt, suggested:section.suggested });
    const dimensions = page ? storyboardSampleSheet(6, row.portrait) : output || undefined;
    sheets.push({ imageUrl:row.src, aspectRatio:row.portrait ? '9:16' : '16:9',
      frameCount:row.count, durationSec:row.end - row.start, width:dimensions?.width, height:dimensions?.height,
      ...(!demo && { jobId:row.jobId, imageRef:output ? output.ref : undefined, thumbUrl:row.preview }) });
  }
  const base = { sheets, cuts:playback.cuts, audio, example:Boolean(demo) };
  if (playback.durationSec > HAPPYWAN_MAX_DURATION_SEC) return {...base,issue:'length'};
  if (sheets.some(s => s.aspectRatio !== sheets[0].aspectRatio)) return {...base,issue:'orientation'};
  const prompt = storyboardFilmPrompt(parts);
  if (!prompt) return {...base,issue:'prompt'};
  if (prompt.length > HAPPYWAN_PROMPT_MAX_CHARS) return {...base,issue:'size'};
  return { ...base, prompt };
}
