import { parseBackgroundSettings } from '@/lib/toolbox/quick-settings';
import { validateBackgroundRemovalDuration } from '@/lib/tools-background-removal';
import { BackgroundRemovalToolError } from './background-removal-errors';
import { readToolVideoMetadata } from './toolbox-video-metadata';

type Source = {
  videoUrl: string;
  backgroundColor?: string | null;
  outputContainerAndCodec?: string | null;
  preserveAudio?: boolean | null;
};

/** The web form supplies preview facts only. Price and duration limits use the original file. */
export async function prepareBackgroundRemoval(
  input: Source,
  userId: string,
  intent: 'quote' | 'submit',
  inspect = readToolVideoMetadata,
) {
  const settings = parseBackgroundSettings({
    backgroundColor: input.backgroundColor ?? 'Transparent',
    outputCodec: input.outputContainerAndCodec ?? 'webm_vp9',
    preserveAudio: input.preserveAudio ?? true,
  });
  if (!settings) {
    throw new BackgroundRemovalToolError('Check the export format. Use WebM VP9 for transparency and disable audio for GIF.', {
      status: 422, code: 'unsupported_background_output',
    });
  }
  const facts = await inspect(input.videoUrl, userId, { refresh: intent === 'submit' }).catch(() => {
    throw new BackgroundRemovalToolError('Unable to verify this video. Retry or upload an MP4, MOV or WebM file.', {
      status: 422, code: 'video_metadata_required',
    });
  });
  const durationError = validateBackgroundRemovalDuration(facts.durationSec);
  if (durationError) throw new BackgroundRemovalToolError(durationError, { status: 422, code: 'video_metadata_required' });
  return {
    ...settings,
    videoMetadata: { width: facts.width, height: facts.height, durationSec: Math.ceil(facts.durationSec), fps: facts.fps },
  };
}
