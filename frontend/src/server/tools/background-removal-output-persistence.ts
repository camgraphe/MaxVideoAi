import { createBoundedMediaDownloader } from '@/server/bounded-media-download';
import { MAX_TOOL_OUTPUT_BYTES, inspectToolVideoBuffer } from './toolbox-video-metadata';
import { BackgroundRemovalToolError } from './background-removal-errors';
import { getBackgroundRemovalOutputExtension } from '@/lib/tools-background-removal';
import { isStorageConfigured, recordUserAsset, uploadFileBuffer } from '@/server/storage';
import { createUploadImageThumbnail, createUploadVideoThumbnail } from '@/server/upload-thumbnails';
import type {
  BackgroundRemovalEngineId,
  BackgroundRemovalOutputCodec,
  BackgroundRemovalToolOutput,
} from '@/types/tools-background-removal';
import { formatBackgroundRemovalVideoMime } from './background-removal-request-utils';

export const BACKGROUND_REMOVAL_PRORES_RETENTION_DAYS = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function buildBackgroundRemovalOutputRetentionMetadata(
  outputCodec: BackgroundRemovalOutputCodec | 'mov_proresks',
  now = new Date()
): { premiumFormat: boolean; retentionDays: number | null; expiresAt: string | null } {
  if (outputCodec !== 'mov_proresks') {
    return {
      premiumFormat: false,
      retentionDays: null,
      expiresAt: null,
    };
  }

  return {
    premiumFormat: true,
    retentionDays: BACKGROUND_REMOVAL_PRORES_RETENTION_DAYS,
    expiresAt: new Date(now.getTime() + BACKGROUND_REMOVAL_PRORES_RETENTION_DAYS * MS_PER_DAY).toISOString(),
  };
}

const download = createBoundedMediaDownloader({
  accepted: ['video/webm', 'video/mp4', 'video/quicktime', 'video/x-matroska', 'image/gif', 'application/octet-stream'],
  maxBytes: MAX_TOOL_OUTPUT_BYTES,
});

type Expected = {
  outputCodec: BackgroundRemovalOutputCodec;
  transparent: boolean;
  preserveAudio: boolean;
  durationSec: number;
};

/** A provider may fall back to black on a format mismatch. Inspect the downloaded stream before publishing. */
export function validateRemovalOutput(expected: Expected, actual: Awaited<ReturnType<typeof inspectToolVideoBuffer>>) {
  const { facts, codec, hasAlpha, format, brand } = actual;
  const [container, compression] = expected.outputCodec.split('_');
  const matchesCodec = codec === (compression === 'h265' ? 'hevc' : compression ?? 'gif');
  const matchesContainer = container === 'gif' ? format === 'gif'
    : container === 'webm' || container === 'mkv'
      ? format.split(',').includes('matroska') && actual.docType === (container === 'webm' ? 'webm' : 'matroska')
    : format.split(',').includes('mov') && (container === 'mov' ? brand === 'qt' : brand !== 'qt');
  if (!matchesCodec || !matchesContainer || (expected.transparent && !hasAlpha)
      || facts.hasAudio !== expected.preserveAudio || Math.abs(facts.durationSec - expected.durationSec) > 0.25) {
    throw new BackgroundRemovalToolError('The export did not match the requested format, transparency, audio or duration.', {
      status: 502, code: 'background_output_mismatch',
    });
  }
}

export async function persistBackgroundRemovalOutput(params: Expected & {
  output: BackgroundRemovalToolOutput;
  userId: string;
  jobId: string;
  providerJobId?: string | null;
  engineId: BackgroundRemovalEngineId;
  engineLabel: string;
}): Promise<BackgroundRemovalToolOutput> {
  const { output, userId, jobId, providerJobId, engineId, engineLabel, outputCodec } = params;
  if (!isStorageConfigured()) throw new Error('MaxVideoAI storage is required for background removal outputs');
  if (!output.url) throw new Error('Background removal output URL is missing');

  try {
    const { bytes: buffer } = await download({ file_id: jobId, download_url: output.url });
    const inspected = await inspectToolVideoBuffer(buffer);
    validateRemovalOutput(params, inspected);
    const { width, height, durationSec } = inspected.facts;
    const mime = formatBackgroundRemovalVideoMime(outputCodec);
    const extension = getBackgroundRemovalOutputExtension(outputCodec);
    const retention = buildBackgroundRemovalOutputRetentionMetadata(outputCodec);
    const upload = await uploadFileBuffer({
      data: buffer,
      mime,
      userId,
      prefix: 'background-removal',
      fileName: `background-removal-${engineId}.${extension}`,
    });
    const createThumbnail = mime === 'image/gif' ? createUploadImageThumbnail : createUploadVideoThumbnail;
    const thumbUrl = await createThumbnail({
      data: buffer,
      decodeVp9Alpha: params.transparent && outputCodec === 'webm_vp9',
      userId,
      fileName: `background-removal-${engineId}`,
    }).catch(() => null);
    const assetId = await recordUserAsset({
      userId,
      url: upload.url,
      mime,
      width, height,
      size: buffer.length,
      source: 'background-removal',
      metadata: {
        jobId,
        providerJobId: providerJobId ?? null,
        tool: 'background-removal',
        engineId,
        engineLabel,
        thumbUrl,
        outputCodec,
        premiumFormat: retention.premiumFormat,
        retentionDays: retention.retentionDays,
        expiresAt: retention.expiresAt,
      },
    });

    return {
      ...output, width, height, durationSec,
      url: upload.url,
      thumbUrl: thumbUrl ?? (params.transparent ? null : output.thumbUrl ?? null),
      mimeType: mime,
      assetId,
      source: 'background-removal',
      persisted: true,
    };
  } catch (error) {
    console.warn('[tools/background-removal] failed to persist output', {
      engineId,
      jobId,
      code: error instanceof BackgroundRemovalToolError ? error.code : 'output_persistence_error',
    });
    throw error;
  }
}
