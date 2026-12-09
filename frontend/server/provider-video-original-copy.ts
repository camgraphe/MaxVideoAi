import { createHash } from 'node:crypto';
import { firstVideoStream, type VideoProbeResult } from '@/lib/generated-video-media-facts';
import { probeGeneratedVideoFile, publishVideoFacts, type GeneratedVideoFactsCallback } from './media/generated-video-facts';
import { mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { uploadFilePath } from './storage';
import { storeWanRecoveredVideo } from './wan-recovered-video-storage';
import { ownedPrivateVideoWriteOptions } from './owned-private-video-output';

const MAX_COPY_BYTES = 450 * 1024 * 1024; // One file within the serverless temporary disk budget.

/** Restrict the demuxer as FFprobe may classify a standalone still image as a video stream. */
export async function qualifyPrivateVideoOriginal(
  filePath: string,
  probe: typeof probeGeneratedVideoFile = probeGeneratedVideoFile,
): Promise<VideoProbeResult> {
  const result = await probe(filePath, 'mp4').catch(() => null);
  const packets = Number(result && firstVideoStream(result)?.nb_read_packets);
  if (!result || !Number.isSafeInteger(packets) || packets < 1) {
    throw new Error('Private original has no verified video stream packets.');
  }
  return result;
}

type OriginalCopyOptions = {
  jobId: string;
  userId?: string | null;
  outputFormat?: 'mp4' | 'mov';
  idempotentOutput?: boolean;
  ownedPrivateOutput?: boolean;
  onVideoMediaFacts?: GeneratedVideoFactsCallback;
  onDownloadComplete?: (sizeBytes: number) => void;
  onUploadStart?: (sizeBytes: number) => AbortSignal | undefined;
};

/** Bounded disk streaming; the provider original is uploaded byte-for-byte. */
export async function copyProviderVideoOriginal(response: Response, options: OriginalCopyOptions,
  dependencies: { upload: typeof uploadFilePath; maxBytes: number; probe?: typeof probeGeneratedVideoFile } = { upload: uploadFilePath, maxBytes: MAX_COPY_BYTES }): Promise<string> {
  const declared = Number(response.headers.get('content-length'));
  if (declared > dependencies.maxBytes) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error('Provider video exceeds the direct-copy disk budget.');
  }
  if (!response.body) throw new Error('Provider video body is missing.');
  const directory = await mkdtemp(join(tmpdir(), 'provider-original-'));
  const format = options.outputFormat ?? 'mp4';
  const filePath = join(directory, `original.${format}`);
  const file = await open(filePath, 'w');
  const reader = response.body.getReader();
  let bytes = 0;
  const hash = options.userId && options.onVideoMediaFacts ? createHash('sha256') : null;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > dependencies.maxBytes) throw new Error('Provider video exceeds the direct-copy disk budget.');
      hash?.update(chunk.value);
      await file.writeFile(chunk.value);
    }
    options.onDownloadComplete?.(bytes);
    await file.close();
    if (!bytes || (declared > 0 && declared !== bytes)) throw new Error('Provider video download is incomplete.');
    if (options.idempotentOutput && format !== 'mp4') throw new Error('Recovered Wan output must be MP4.');
    const privateWrite = options.ownedPrivateOutput ? ownedPrivateVideoWriteOptions(options.userId) : undefined;
    if (privateWrite && options.idempotentOutput) throw new Error('Private video storage cannot use the Wan recovery destination.');
    const probeFile = dependencies.probe ?? probeGeneratedVideoFile;
    const verified = privateWrite ? await qualifyPrivateVideoOriginal(filePath, probeFile) : null;
    const signal = options.onUploadStart?.(bytes);
    const upload = options.idempotentOutput
      ? await storeWanRecoveredVideo(options, filePath, bytes)
      : await dependencies.upload({ path: filePath, sizeBytes: bytes, mime: format === 'mov' ? 'video/quicktime' : 'video/mp4',
        userId: options.userId, prefix: 'renders', fileName: `${options.jobId}-original.${format}`, ...privateWrite, signal });
    const uploaded = upload.url;
    // A concurrent winner may hold the remuxed variant. Measurements describe only the bytes we stored.
    if (hash && options.onVideoMediaFacts && (!('created' in upload) || upload.created)) {
      const probe = verified ?? await probeFile(filePath).catch(() => null);
      publishVideoFacts(probe, { url: uploaded, sha256: hash.digest('hex'), sizeBytes: bytes }, options.onVideoMediaFacts);
    }
    return uploaded;
  } finally {
    await reader.cancel().catch(() => undefined);
    await file.close().catch(() => undefined);
    await rm(directory, { recursive: true, force: true });
  }
}
