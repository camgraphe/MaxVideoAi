import { z } from 'zod';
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
}).strict().refine(value => validStoryboardCuts(value.count, { 4: 6, 6: 10, 8: 15 }[value.count], value.cuts),
  'Shot times must match the storyboard duration.');

export type StoryboardContext = z.infer<typeof storyboardContextSchema>;
