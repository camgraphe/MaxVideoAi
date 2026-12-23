import { z } from 'zod';
import { validStoryboardPanels } from '@/lib/storyboard-sequence';
import { validStoryboardCuts } from '@/lib/storyboard-timing';

const shotCount = z.union([z.literal(4), z.literal(6), z.literal(8)]);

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
  voice: z.object({
    shot: z.number().int().min(1).max(8), speaker: z.string().max(60), direction: z.string().max(300),
    sound: z.string().max(150),
  }).strict().optional(),
  editShots: z.array(z.number().int()).min(1).max(8).optional(),
}).strict().refine(value => !value.voice || (!value.editShots && !value.attachedOpening
  && value.voice.shot <= value.count), 'Dialogue belongs to a single shot.')
  .refine(value => !value.editShots || (!value.preceding && !value.attachedOpening
  && validStoryboardPanels(value.editShots, value.count)), 'Invalid selection for a storyboard edit.')
  .refine(value => validStoryboardCuts(value.count, { 4: 6, 6: 10, 8: 15 }[value.count], value.cuts),
  'Shot times must match the storyboard duration.');

export type StoryboardContext = z.infer<typeof storyboardContextSchema>;
