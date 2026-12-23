'use client';
import { useEffect, useRef } from 'react';
import { z } from 'zod';
import { consumeGuestCreationFromLocation, listenForGuestCreationLogin } from '@/lib/guest-creation-continuation';
import { getStoryboardDestination } from '@/lib/storyboard-destinations';

import { validStoryboardCuts } from '@/lib/storyboard-timing';

const surface = '/app/tools/storyboard';
const shot = z.string().max(150);
const cutList = (count: number, duration: number) => z.array(z.number()).length(count + 1)
  .refine(cuts => validStoryboardCuts(count, duration, cuts)).optional();
const briefSchema = z.object({
  timing: z.object({ 4: cutList(4, 6), 6: cutList(6, 10), 8: cutList(8, 15) }).strict().optional(),
  subject: z.string().max(2200), action: z.string().max(2600), dialogue: z.string().max(3000), visualNotes: z.string().max(2000),
  style: z.enum(['realistic', 'anime', 'ugc', 'cinema']),
  byLength: z.object({ 4: z.array(shot).length(4).optional(), 6: z.array(shot).length(6).optional(), 8: z.array(shot).length(8).optional() }).strict(),
}).strict();
const draftSchema = z.object({
  brief: briefSchema, previous: briefSchema.nullable(), length: z.enum(['short', 'medium', 'long']),
  layout: z.enum(['visual', 'annotated']).optional(),
  orientation: z.enum(['landscape', 'portrait']), tier: z.enum(['hd', '4k', 'ultra']),
  bundle: z.enum(['seedance', 'kling']), destination: z.string().refine(value => Boolean(getStoryboardDestination(value))),
}).strict();

type Draft = z.infer<typeof draftSchema>;
export type StoryboardBrief = Draft['brief'];

/** Only an explicit guest login stages text and choices. Never stage files, saved boards, prices or a generation intent. */
export function useStoryboardGuestDraft(owner: string | undefined, draft: Draft, restore: (value: Draft) => void) {
  const latest = useRef({ draft, restore });
  useEffect(() => { latest.current = { draft, restore }; });
  useEffect(() => {
    if (!owner) {
      return listenForGuestCreationLogin(surface, () => {
        const current = latest.current.draft;
        const { subject, action, dialogue, visualNotes, byLength } = current.brief;
        if (!subject && !action && !dialogue && !visualNotes && !Object.keys(byLength).length && !current.brief.timing && !current.previous && current.layout !== 'annotated') return null;
        return JSON.stringify(draftSchema.parse(current));
      });
    }
    const raw = consumeGuestCreationFromLocation(surface);
    if (!raw) return;
    try {
      const parsed = draftSchema.safeParse(JSON.parse(raw));
      if (parsed.success) latest.current.restore(parsed.data);
    } catch { /* Invalid one-use continuations leave the ordinary workspace intact. */ }
  }, [owner]);
}
