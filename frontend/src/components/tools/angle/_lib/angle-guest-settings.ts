import { z } from 'zod';
import { applyCinemaSafeParams } from '@/lib/tools-angle';

const draft = z.object({
  engineId: z.enum(['flux-multiple-angles', 'qwen-multiple-angles']),
  params: z.object({
    rotation: z.number().finite().min(0).max(360),
    tilt: z.number().finite().min(-30).max(30),
    zoom: z.number().finite().min(0).max(10),
  }).strict(),
  safeMode: z.boolean(),
  generateBestAngles: z.boolean(),
}).strict();

export function parseGuestAngle(input: unknown) {
  const validated = draft.safeParse(input);
  if (!validated.success) return null;
  const { engineId, params, safeMode, generateBestAngles } = validated.data;
  const { rotation, tilt, zoom } = applyCinemaSafeParams(params, safeMode);
  return { engineId, safeMode, generateBestAngles, params: { rotation, tilt: generateBestAngles ? 0 : tilt, zoom } };
}
