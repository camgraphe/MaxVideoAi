import { z } from 'zod';
import { creatorSettingsSchemas, type CreatorToolId } from '@/lib/toolbox/creator-tools';
import { MOTION_PERFORMANCE, MOTION_GUIDANCE, MOTION_CONTROL, PRODUCT_RETOUCH, PRODUCT_RESTYLE } from '@/lib/toolbox/creator-clip-methods';

export const subtitleGuestSchema = z.object({
  kind: z.enum(['audio', 'video']),
  language: z.enum(['', 'en', 'fr', 'es']),
  keyterms: z.string().max(5100),
}).strict();

const schema = z.object({
  settings: z.unknown(),
  longTake: z.boolean(),
  clipProfile: z.enum([MOTION_PERFORMANCE, MOTION_GUIDANCE, MOTION_CONTROL, PRODUCT_RETOUCH, PRODUCT_RESTYLE]).optional(),
}).strict();

export function creatorGuestDraft(tool: CreatorToolId, value: unknown) {
  const parsed = schema.safeParse(value);
  if (!parsed.success) return null;
  const settings = creatorSettingsSchemas[tool].safeParse(parsed.data.settings);
  if (!settings.success) return null;
  const { clipProfile, longTake } = parsed.data;
  if (tool !== 'lip-sync' && longTake) return null;
  if ('mode' in settings.data && settings.data.mode === 'video' && settings.data.instruction) return null;
  return { settings: settings.data, longTake, clipProfile };
}
