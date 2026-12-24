import { createImageThumbnailBatch, prepareImageRenditions } from '@/server/image-thumbnails';
import type { UpscaleToolRequest, UpscaleToolResponse } from '@/types/tools-upscale';
import { inspectUpscaleImage } from './upscale-image-source';
import { runUpscaleToolBase, UpscaleToolError } from './upscale';

type RunUpscaleImageToolInput = UpscaleToolRequest & {
  userId: string;
};

export async function runImageUpscaleTool(input: RunUpscaleImageToolInput): Promise<UpscaleToolResponse> {
  if (input.mediaType !== 'image') {
    throw new UpscaleToolError('Image upscale route only accepts image media.', {
      status: 400,
      code: 'invalid_media_type',
    });
  }

  const measured = await inspectUpscaleImage(input, input.userId);
  return runUpscaleToolBase({ ...input, ...measured }, {
    createImageThumbnailBatch,
    prepareImageRenditions,
  });
}
