'use client';
import { useEffect, useRef } from 'react';
import { z } from 'zod';
import { consumeGuestCreationFromLocation, listenForGuestCreationLogin } from '@/lib/guest-creation-continuation';
import { getStoryboardDestination, STORYBOARD_VIDEO_RESOLUTIONS } from '@/lib/storyboard-destinations';

import { storyboardNameSchema, storyboardCueSchema, storyboardPromptEditSchema } from '@/lib/storyboard-script';
import { validStoryboardCuts } from '@/lib/storyboard-timing';

const surface = '/app/tools/storyboard';
const shot = z.string().max(150);
const cutList = (count: number, duration: number) => z.array(z.number()).length(count + 1)
  .refine(cuts => validStoryboardCuts(count, duration, cuts)).optional();
const cueList = (count: number) => z.array(storyboardCueSchema.nullable()).length(count).optional();
const briefSchema = z.object({
  name: storyboardNameSchema.optional(),
  cues: z.object({ 4: cueList(4), 6: cueList(6), 8: cueList(8) }).strict().optional(),
  audio: z.boolean().optional(),
  timing: z.object({ 4: cutList(4, 6), 6: cutList(6, 10), 8: cutList(8, 15) }).strict().optional(),
  subject: z.string().max(2200), action: z.string().max(2600), dialogue: z.string().max(3000), visualNotes: z.string().max(2000),
  style: z.enum(['realistic', 'anime', 'ugc', 'cinema']),
  byLength: z.object({ 4: z.array(shot).length(4).optional(), 6: z.array(shot).length(6).optional(), 8: z.array(shot).length(8).optional() }).strict(),
}).strict();
const draftSchema = z.object({
  brief: briefSchema, previous: briefSchema.nullable(), length: z.enum(['short', 'medium', 'long']),
  layout: z.enum(['visual', 'annotated']).optional(),
  prompt: storyboardPromptEditSchema.optional(),
  resolution: z.enum(STORYBOARD_VIDEO_RESOLUTIONS).optional(),
  orientation: z.enum(['landscape', 'portrait']), tier: z.enum(['hd', '4k', 'ultra']),
  bundle: z.enum(['seedance', 'kling']), destination: z.string().refine(value => Boolean(getStoryboardDestination(value))),
}).strict();

type Draft = z.infer<typeof draftSchema>;
export type StoryboardBrief = Draft['brief'];

// Stage the actual text visible in the inspector, including cuts and dialogue
// added after the author's last manual edit. Never stage assets or an operation.
export function useStoryboardGuestLogin(owner: string | undefined, draft: Draft) {
  const latest = useRef(draft);
  useEffect(() => { latest.current = draft; });
  useEffect(() => {
    if (owner) return;
    return listenForGuestCreationLogin(surface, () => {
      const current = latest.current;
      const { name, subject, action, dialogue, visualNotes, byLength, timing, cues } = current.brief;
      if (!name && !subject && !action && !dialogue && !visualNotes && !Object.keys(byLength).length &&
          !timing && !cues && !current.previous && !current.prompt && current.layout !== 'annotated') return null;
      return JSON.stringify(draftSchema.parse(current));
    });
  }, [owner]);
}

/** Consume at workspace level only once, independent of any open board or tab. */
export function useStoryboardGuestDraft(owner: string | undefined, restore: (value: Draft) => void) {
  const latest = useRef(restore);
  useEffect(() => { latest.current = restore; });
  useEffect(() => {
    if (!owner) return;
    const raw = consumeGuestCreationFromLocation(surface);
    if (!raw) return;
    try {
      const parsed = draftSchema.safeParse(JSON.parse(raw));
      if (parsed.success) latest.current(parsed.data);
    } catch { /* Invalid one-use continuations leave the ordinary workspace intact. */ }
  }, [owner]);
}
