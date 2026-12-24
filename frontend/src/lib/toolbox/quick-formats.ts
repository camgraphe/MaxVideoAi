// Reusable settings are bundled in server renders as well as workspaces.
// Keep this contract independent of provider catalogues, pricing and browser imports.
import { z } from 'zod';
import type { BackgroundRemovalOutputCodec } from '../../../types/tools-background-removal';

export const BACKGROUND_REMOVAL_STUDIO_COLORS = [
  'Transparent',
  'Black',
  'White',
  'Gray',
  'Red',
  'Green',
  'Blue',
  'Yellow',
  'Cyan',
  'Magenta',
  'Orange',
] as const;

export const BACKGROUND_REMOVAL_OUTPUT_CODECS = [
  'webm_vp9',
  'mp4_h264',
  'mp4_h265',
  'mov_h265',
  'mkv_h265',
  'mkv_h264',
  'mkv_vp9',
  'gif',
] as const satisfies readonly BackgroundRemovalOutputCodec[];

export function isBackgroundRemovalOutputSupported(settings: {
  backgroundColor: string; outputCodec: string; preserveAudio: boolean;
}) {
  const { backgroundColor, outputCodec, preserveAudio } = settings;
  // Bria may replace transparency with black on unsupported formats. Never buy that fallback.
  return BACKGROUND_REMOVAL_STUDIO_COLORS.some(color => color === backgroundColor)
    && BACKGROUND_REMOVAL_OUTPUT_CODECS.some(codec => codec === outputCodec)
    && (backgroundColor !== 'Transparent' || outputCodec === 'webm_vp9')
    && !(outputCodec === 'gif' && preserveAudio);
}

export const backgroundImageSettingsSchema = z.object({
  backgroundColor: z.enum(BACKGROUND_REMOVAL_STUDIO_COLORS),
  outputFormat: z.literal('png'),
}).strict();

/** The reusable block has no provider choice. The standalone draft also validates the chosen method. */
export const upscaleSettingsSchema = z.object({
  mode: z.enum(['factor', 'target']),
  factor: z.union([z.literal(2), z.literal(4)]),
  targetResolution: z.enum(['720p', '1080p', '1440p', '2160p']),
  outputFormat: z.enum(['jpg', 'png', 'webp', 'mp4', 'webm', 'mov', 'gif']),
}).strict();

export const backgroundSettingsSchema = z.object({
  backgroundColor: z.enum(BACKGROUND_REMOVAL_STUDIO_COLORS),
  outputCodec: z.enum(BACKGROUND_REMOVAL_OUTPUT_CODECS),
  preserveAudio: z.boolean(),
}).strict().refine(isBackgroundRemovalOutputSupported, 'Choose WebM VP9 for transparency and disable audio for GIF.');
