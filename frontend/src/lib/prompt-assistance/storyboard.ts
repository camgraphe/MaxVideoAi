import { z } from 'zod';
import { storyboardCueSchema } from '@/lib/storyboard-script';
import { validStoryboardPanels } from '@/lib/storyboard-sequence';
import { storyboardPreset, STORYBOARD_OPENING_DESTINATION } from '@/lib/storyboard-destinations';
import { validStoryboardTiming } from '@/lib/storyboard-timing';

const shotCount = z.union([z.literal(4), z.literal(6), z.literal(8)]);

const aspectRatio = z.enum(['16:9', '9:16']);
const illustration = z.enum(['original', 'rescue', 'key', 'gate']);

// A neighboring board gives Milo context for a cut. Its reference slot
// indexes the existing verified media list. Nothing here authorizes a URL.
const linkedBoard = z.object({
  number: z.number().int().positive(),
  firstSecond: z.number().int().nonnegative(),
  aspectRatio,
  cuts: z.array(z.number().finite()).min(5).max(9),
  directions: z.array(z.string().max(150)).min(4).max(8),
  sound: z.array(z.string().max(500)).max(8).optional(),
  slot: z.number().int().min(0).max(6).optional(),
  illustration: illustration.optional(),
}).strict().refine(row => [4,6,8].includes(row.directions.length)
  && validStoryboardTiming(row.directions.length, row.cuts)
  && (!row.sound || row.sound.length === row.directions.length)
  && (!row.illustration || (row.slot === undefined && row.directions.length === 6 && (
    row.number === 1 ? ['original','rescue'].includes(row.illustration)
      : row.number === 2 ? row.illustration === 'key' : row.number === 3 && row.illustration === 'gate'
  ))), 'Invalid linked board.');

/** Editor context only. A reference is admitted exclusively through draft.references. */
export const storyboardContextSchema = z.object({
  count: shotCount,
  cuts: z.array(z.number().finite()).min(5).max(9),
  orientation: z.enum(['portrait', 'landscape']),
  layout: z.enum(['visual', 'annotated']),
  scene: z.string().max(2200),
  action: z.string().max(2600),
  dialogue: z.string().max(3000),
  notes: z.string().max(2000).optional(),
  style: z.enum(['realistic', 'anime', 'ugc', 'cinema']).optional(),
  board: z.number().int().positive().optional(),
  preceding: z.boolean().optional(),
  attachedOpening: z.boolean().optional(),
  // One chat owns the entire cut, regardless of the eventual video preset.
  // Never send a URL, a template or another board's text as a reference here.
  editor: z.object({
    aspectRatio,
    seconds: z.number().int().min(2).max(45),
    // Only the duration of a complete, copyable sequence. The editable
    // video prompt and its time markers always belong to the active board.
    filmSeconds: z.number().int().min(4).max(45).optional(),
    selected: z.array(z.number().int()).max(8),
    // A proposed change to exactly the selected pictures (or the entire saved sheet).
    pendingEdit: z.string().trim().min(1).max(1200).optional(),
    videoTarget: z.string().max(80).refine(id => Boolean(storyboardPreset(id)) || id === STORYBOARD_OPENING_DESTINATION.id),
    videoPrompt: z.string().max(12000).optional(),
    sound: z.boolean().optional(),
    cues: z.array(storyboardCueSchema.nullable()).min(4).max(8).optional(),
    resolution: z.string().max(20).optional(),
    state: z.enum(['draft', 'example', 'saved']),
    // Public illustrations are server-resolved identifiers, never client URLs.
    illustration: illustration.optional(),
    linkedBoards: z.array(linkedBoard).min(1).max(2).optional(),
    boards: z.number().int().min(1).max(3).optional(),
    firstSecond: z.number().int().nonnegative().optional(),
  }).strict().optional(),
  voice: z.object({
    shot: z.number().int().min(1).max(8), speaker: z.string().max(60), direction: z.string().max(300),
    sound: z.string().max(150),
  }).strict().optional(),
  editShots: z.array(z.number().int()).min(1).max(8).optional(),
}).strict().refine(value => !value.voice || (!value.editShots && !value.attachedOpening
  && value.voice.shot <= value.count), 'Dialogue belongs to a single shot.')
  .refine(value => !value.editor || (!value.voice && !value.editShots
    && value.editor.aspectRatio === (value.orientation === 'portrait' ? '9:16' : '16:9')
    && value.editor.seconds === value.cuts[value.count]
    && (!value.editor.pendingEdit || value.editor.state === 'saved')
    && (!value.editor.illustration || (value.editor.state === 'example'
      && (value.editor.illustration === 'original' || value.count === 6)))
    && (!value.editor.cues || value.editor.cues.length === value.count)
    && (!value.editor.selected.length || validStoryboardPanels(value.editor.selected, value.count))),
  'The editor must describe the same board, selection and time range.')
  .refine(value => {
    const { editor, board } = value;
    if (!editor?.linkedBoards) return editor?.filmSeconds === undefined;
    if (!board || editor.firstSecond === undefined || !value.editor) return false;
    const neighbors = editor.linkedBoards;
    const timeline = [...neighbors, { number:board, firstSecond:editor.firstSecond, cuts:value.cuts }]
      .sort((a,b) => a.number - b.number);
    if (editor.filmSeconds !== undefined) {
      const last = timeline.at(-1)!;
      if (editor.state === 'draft' || timeline[0].number !== 1 || timeline[0].firstSecond !== 0
        || neighbors.some(row => row.aspectRatio !== editor.aspectRatio)
        || last.firstSecond + last.cuts.at(-1)! !== editor.filmSeconds) return false;
    }
    return timeline.every((row,i) => i === 0 || (row.number === timeline[i - 1].number + 1
      && row.firstSecond === timeline[i - 1].firstSecond + timeline[i - 1].cuts.at(-1)!))
      && neighbors.every((row, i) => (row.slot === undefined || neighbors.findIndex(item => item.slot === row.slot) === i)
        && (editor.state === 'example' ? Boolean(row.illustration && editor.illustration && row.aspectRatio === editor.aspectRatio)
          : !row.illustration && row.number < board && (row.slot !== 0 || (value.preceding && row.number === board - 1))));
  }, 'Linked shots must belong to adjacent boards on the same timeline.')
  .refine(value => !value.editShots || (!value.preceding && !value.attachedOpening
  && validStoryboardPanels(value.editShots, value.count)), 'Invalid selection for a storyboard edit.')
  .refine(value => validStoryboardTiming(value.count, value.cuts),
  'Shot times must match the storyboard duration.');

export type StoryboardContext = z.infer<typeof storyboardContextSchema>;
