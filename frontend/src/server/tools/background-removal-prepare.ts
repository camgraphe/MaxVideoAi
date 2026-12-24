import { parseBackgroundSettings } from '@/lib/toolbox/quick-settings';
import { toolAssetRefSchema, type ToolAssetRef } from '@/lib/toolbox/contract';
import { createConversationMediaReadAccess } from '@/server/studio/conversation-media-read-access';
import { resolveStudioMedia } from '@/server/studio/media-resolver';
import { validateBackgroundRemovalDuration } from '@/lib/tools-background-removal';
import { BackgroundRemovalToolError } from './background-removal-errors';
import { readToolVideoMetadata } from './toolbox-video-metadata';

type Source = {
  videoUrl: string;
  sourceRef?: ToolAssetRef;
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
  media = { resolve: resolveStudioMedia, access: createConversationMediaReadAccess },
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
  let downloadUrl = input.videoUrl;
  let sourceRef: ToolAssetRef | undefined;
  if (input.sourceRef !== undefined) {
    try {
      sourceRef = toolAssetRefSchema.parse(input.sourceRef);
      if (sourceRef.kind !== 'video') throw new Error('Unsupported kind');
      const source = await media.resolve(userId, sourceRef);
      if (source.kind !== 'video' || source.url !== input.videoUrl) throw new Error('Changed video');
      downloadUrl = (await media.access(userId, source)).url;
    } catch {
      throw new BackgroundRemovalToolError('Choose this video again from your library.', {
        status: 422, code: 'background_source_unavailable',
      });
    }
  }
  const facts = await inspect(downloadUrl, userId, {
    refresh: intent === 'submit', ownedUrl: sourceRef ? input.videoUrl : undefined,
  }).catch(() => {
    throw new BackgroundRemovalToolError('Unable to verify this video. Retry or upload an MP4, MOV or WebM file.', {
      status: 422, code: 'video_metadata_required',
    });
  });
  const durationError = validateBackgroundRemovalDuration(facts.durationSec);
  if (durationError) throw new BackgroundRemovalToolError(durationError, { status: 422, code: 'video_metadata_required' });
  return {
    ...settings,
    sourceRef, downloadUrl,
    sourceDuration: facts.durationSec,
    sourceDigest: facts.sourceDigest,
    sourceHasAudio: facts.hasAudio,
    videoMetadata: { width: facts.width, height: facts.height, durationSec: Math.ceil(facts.durationSec), fps: facts.fps },
  };
}
