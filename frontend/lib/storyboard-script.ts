import { z } from 'zod';
import { getStoryboardVideoTarget, STORYBOARD_VIDEO_RESOLUTIONS, supportsStoryboardDuration, supportsStoryboardResolution } from './storyboard-destinations';
import { isGridCount } from './storyboard-grid';
import { validStoryboardTiming } from './storyboard-timing';

const line = (max: number) => z.string().max(max).refine(value => !/[\n\r\u0000]/.test(value));
export const storyboardNameSchema = line(80);
export const storyboardCueSchema = z.object({
  speaker: line(60),
  line: line(240),
  sound: line(150),
  silent: z.boolean(),
}).strict();
export type StoryboardCue = z.infer<typeof storyboardCueSchema>;
export const EMPTY_CUE: StoryboardCue = { speaker: '', line: '', sound: '', silent: false };
export type StoryboardCues = (StoryboardCue | null)[];

// A suggested prompt may exceed the generator limit when it preserves long dialogue.
// Its editable copy must fit before transfer. Keep both bounded during review.
export const STORYBOARD_SCRIPT_TEXT_LIMIT = 12_000;
export const storyboardPromptEditSchema = z.object({
  base: z.string().max(STORYBOARD_SCRIPT_TEXT_LIMIT), text: z.string().max(STORYBOARD_SCRIPT_TEXT_LIMIT),
}).strict();
const target = z.string().max(80).refine(key => key === 'universal' || Boolean(getStoryboardVideoTarget(key)));

export const plannedBoardsSchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);
export type PlannedBoards = z.infer<typeof plannedBoardsSchema>;
export const storyboardScriptSchema = z.object({
  plannedBoards: plannedBoardsSchema.optional(),
  name: storyboardNameSchema.optional(),
  cuts: z.array(z.number().finite()).min(5).max(9),
  // Legacy/global dialogue stays distinct from per-shot changes. Null inherits a line,
  // an explicit empty cue clears one, and silent asks for actual silence.
  dialogue: z.string().max(3000).optional(),
  inherited: z.array(z.string().max(3000)).min(4).max(8).optional(),
  cues: z.array(storyboardCueSchema.nullable()).min(4).max(8).optional(),
  generateAudio: z.boolean().optional(),
  destination: z.object({ target, opening: z.boolean(), resolution: z.enum(STORYBOARD_VIDEO_RESOLUTIONS).optional() }).strict()
    .refine(({ target, resolution, opening }) => target === 'universal'
      ? !opening && !resolution : !resolution || supportsStoryboardResolution(target, resolution)).optional(),
  prompt: storyboardPromptEditSchema.extend({ target, opening: z.boolean() }).optional(),
}).strict().refine(value => {
  const count = value.cuts.length - 1;
  const destination = getStoryboardVideoTarget(value.destination?.target ?? value.prompt?.target);
  return isGridCount(count) && validStoryboardTiming(count, value.cuts)
    && (!destination || supportsStoryboardDuration(destination.id, value.cuts[count]))
    && (!value.cues || value.cues.length === count)
    && (!value.inherited || (value.inherited.length === count && value.inherited.join('').length <= 4200));
}, 'Sound and cuts must belong to this board.');
export type StoryboardScript = z.infer<typeof storyboardScriptSchema>;

export function readStoryboardScript(value: unknown, count?: number | null) {
  const result = storyboardScriptSchema.safeParse(value);
  if (!result.success || !count || result.data.cuts.length !== count + 1) return;
  return result.data;
}

export function cueText(cue: StoryboardCue): string {
  if (cue.silent) return 'Silence.';
  const words = cue.line.trim();
  const speech = words && `${cue.speaker.trim() || 'Voice'}: “${words}”`;
  const sound = cue.sound.trim();
  return [speech, sound && `Sound: ${sound}`].filter(Boolean).join(' ');
}

export function scriptAudio(script: StoryboardScript): string[] {
  return script.cuts.slice(1).map((_, index) => {
    const cue = script.cues?.[index];
    return cue ? cueText(cue) : script.inherited?.[index] ?? '';
  });
}

export function scriptWithCues(script: StoryboardScript, index: number, cue: StoryboardCue | null) {
  const cues = script.cuts.slice(1).map((_, i) => i === index ? cue : script.cues?.[i] ?? null);
  return { ...script, cues };
}

/** A prompt summary must never resurrect a cleared or superseded line. */
export function scriptFields(script: StoryboardScript) {
  const soundByShot = scriptAudio(script);
  return {
    script, cuts: script.cuts, durationSec: script.cuts[script.cuts.length - 1], soundByShot,
    dialogue: script.cues?.some(Boolean) ? '' : script.dialogue ?? '',
    audioEnabled: script.generateAudio ?? soundByShot.some(text => !!text && text !== 'Silence.'),
  };
}
