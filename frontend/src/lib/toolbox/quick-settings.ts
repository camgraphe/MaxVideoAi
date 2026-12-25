import { z } from 'zod';
import { listUpscaleToolEngines } from '@/config/tools-upscale-engines';
import type { UpscaleMediaType } from '@/types/tools-upscale';
import { backgroundImageSettingsSchema, backgroundSettingsSchema, upscaleSettingsSchema } from './quick-formats';

const upscaleDraft = upscaleSettingsSchema.extend({ engineId: z.string(), mediaType: z.enum(['image', 'video']) });

export function parseUpscaleSettings(value: unknown, kind: UpscaleMediaType) {
  const parsed = upscaleDraft.safeParse(value);
  if (!parsed.success || parsed.data.mediaType !== kind) return null;
  const { engineId, mode, targetResolution, factor, outputFormat } = parsed.data;
  const engine = listUpscaleToolEngines(kind).find(item => item.id === engineId);
  if (!engine || !engine.supportedModes.includes(mode) || !engine.supportedOutputFormats.includes(outputFormat)) return null;
  if (!engine.supportedUpscaleFactors.includes(factor)) return null;
  if (mode === 'target' && !engine.supportedTargetResolutions?.includes(targetResolution)) return null;
  return { ...parsed.data, engineId: engine.id };
}

export function parseBackgroundSettings(value: unknown) {
  const parsed = backgroundSettingsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Separate from the server's video contract. Restore only the visible mode and its export settings. */
export function parseCutoutDraft(value: unknown) {
  const image = backgroundImageSettingsSchema.safeParse(value);
  return image.success ? image.data : parseBackgroundSettings(value);
}
