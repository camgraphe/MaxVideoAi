import { createHash } from 'node:crypto';
import { type GeneratedVideoFacts } from '@/lib/generated-video-media-facts';
import { probeGeneratedVideoFile, publishVideoFacts } from './media/generated-video-facts';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { normalizeMediaUrl } from '@/lib/media';
import { ensureExecutableFfmpegPath } from '@/server/ffmpeg-runtime';
import { isStorageConfigured, uploadFileBuffer } from '@/server/storage';
import { copyProviderVideoOriginal } from './provider-video-original-copy';
import { ownedPrivateVideoWriteOptions } from './owned-private-video-output';
import { existingWanRecoveredVideo, storeWanRecoveredVideo } from './wan-recovered-video-storage';

type EnsureFastStartVideoOptions = {
  jobId: string;
  userId?: string | null;
  videoUrl: string;
  idempotentOutput?: boolean;
  ownedPrivateOutput?: boolean;
  onVideoMediaFacts?: (facts: GeneratedVideoFacts) => void;
};

export type EnsureFastStartVideoDependencies = {
  probeVideoFileFn?: typeof probeGeneratedVideoFile;
  fetchFn?: typeof fetch;
  isStorageConfiguredFn?: typeof isStorageConfigured;
  isStorageUrlFn?: typeof isStorageUrl;
  getFfmpegPathFn?: typeof getFfmpegPath;
  ensureExecutableFfmpegPathFn?: typeof ensureExecutableFfmpegPath;
  runFastStartFn?: typeof runFastStart;
  uploadFileBufferFn?: typeof uploadFileBuffer;
  copyProviderVideoOriginalFn?: typeof copyProviderVideoOriginal;
};

const requireForRuntime = createRequire(import.meta.url);
const DEFAULT_MAX_BYTES = 80 * 1024 * 1024;
const DOWNLOAD_HEADER_TIMEOUT_MS = 45_000;
const DOWNLOAD_BODY_TIMEOUT_MS = 120_000;
let ffmpegPathResolved = false;
let resolvedFfmpegPath: string | null = null;

function getFfmpegPath(): string | null {
  if (ffmpegPathResolved) {
    return resolvedFfmpegPath;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const ffmpeg = requireForRuntime('@ffmpeg-installer/ffmpeg');
    resolvedFfmpegPath = typeof ffmpeg === 'string' ? ffmpeg : typeof ffmpeg?.path === 'string' ? ffmpeg.path : null;
  } catch (error) {
    console.warn('[video-faststart] unable to resolve ffmpeg binary', error);
    resolvedFfmpegPath = null;
  }
  ffmpegPathResolved = true;
  return resolvedFfmpegPath;
}

function getMaxBytes(): number {
  const configured = Number(process.env.VIDEO_FASTSTART_MAX_BYTES);
  return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_MAX_BYTES;
}

function isStorageUrl(videoUrl: string): boolean {
  try {
    const parsed = new URL(videoUrl);
    const publicBase = process.env.S3_PUBLIC_BASE_URL?.trim();
    if (publicBase) {
      const base = new URL(publicBase);
      if (parsed.host === base.host) return true;
    }
    const bucket = process.env.S3_BUCKET?.trim();
    if (!bucket) return false;
    const region = process.env.S3_REGION?.trim();
    const regionalHost = region ? `${bucket}.s3.${region}.amazonaws.com` : `${bucket}.s3.amazonaws.com`;
    return parsed.host === regionalHost;
  } catch {
    return false;
  }
}

function isMp4Url(videoUrl: string, contentType?: string | null): boolean {
  if (contentType?.toLowerCase().includes('video/mp4')) return true;
  try {
    return new URL(videoUrl).pathname.toLowerCase().endsWith('.mp4');
  } catch {
    return videoUrl.toLowerCase().includes('.mp4');
  }
}

async function runFastStart(ffmpegPath: string, inputPath: string, outputPath: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    execFile(ffmpegPath, ['-y', '-i', inputPath, '-c', 'copy', '-movflags', '+faststart', outputPath], (error) => {
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    });
  });
}

export async function ensureFastStartVideo(
  options: EnsureFastStartVideoOptions,
  dependencies: EnsureFastStartVideoDependencies = {}
): Promise<string | null> {
  const fetchFn = dependencies.fetchFn ?? fetch;
  const isStorageConfiguredFn = dependencies.isStorageConfiguredFn ?? isStorageConfigured;
  const isStorageUrlFn = dependencies.isStorageUrlFn ?? isStorageUrl;
  const getFfmpegPathFn = dependencies.getFfmpegPathFn ?? getFfmpegPath;
  const ensureExecutableFfmpegPathFn = dependencies.ensureExecutableFfmpegPathFn ?? ensureExecutableFfmpegPath;
  const runFastStartFn = dependencies.runFastStartFn ?? runFastStart;
  const uploadFileBufferFn = dependencies.uploadFileBufferFn ?? uploadFileBuffer;
  const sourceUrl = normalizeMediaUrl(options.videoUrl) ?? options.videoUrl;
  const remuxDisabled = process.env.DISABLE_VIDEO_FASTSTART === '1';
  if (!options.jobId || !/^https?:\/\//i.test(sourceUrl)) return null;
  if (options.ownedPrivateOutput && (!options.userId || options.idempotentOutput)) return null;
  if (process.env.NEXT_PHASE === 'phase-production-build' || (remuxDisabled && !options.ownedPrivateOutput)
    || !isStorageConfiguredFn() || isStorageUrlFn(sourceUrl)) return null;

  if (options.idempotentOutput) {
    // A previous copy can be durable even if the database completion or storage acknowledgement failed.
    try {
      const existing = await existingWanRecoveredVideo(options);
      if (existing) return existing;
    } catch {
      return null;
    }
  }
  const ffmpegPath = remuxDisabled ? null : getFfmpegPathFn();
  if (!ffmpegPath && !options.idempotentOutput && !options.ownedPrivateOutput) return null;

  const controller = new AbortController();
  let headerTimeout: ReturnType<typeof setTimeout> | null = setTimeout(
    () => controller.abort(),
    DOWNLOAD_HEADER_TIMEOUT_MS
  );
  let bodyTimeout: ReturnType<typeof setTimeout> | null = null;
  let tempDir: string | null = null;

  try {
    const response = await fetchFn(sourceUrl, { cache: 'no-store', signal: controller.signal });
    clearTimeout(headerTimeout);
    headerTimeout = null;
    if (!response.ok) {
      console.warn('[video-faststart] source fetch failed', { jobId: options.jobId, status: response.status });
      return null;
    }

    const contentType = response.headers.get('content-type');
    if (!isMp4Url(sourceUrl, contentType)) return null;

    const lengthHeader = response.headers.get('content-length');
    const maxBytes = getMaxBytes();
    if (!ffmpegPath || !lengthHeader || !Number.isFinite(Number(lengthHeader)) || Number(lengthHeader) > maxBytes) {
      bodyTimeout = setTimeout(() => controller.abort(), DOWNLOAD_BODY_TIMEOUT_MS);
      return await (dependencies.copyProviderVideoOriginalFn ?? copyProviderVideoOriginal)(response, options);
    }

    bodyTimeout = setTimeout(() => controller.abort(), DOWNLOAD_BODY_TIMEOUT_MS);
    const buffer = Buffer.from(await response.arrayBuffer());
    clearTimeout(bodyTimeout);
    bodyTimeout = null;
    if ((options.idempotentOutput || options.ownedPrivateOutput) && buffer.length !== Number(lengthHeader)) return null;
    if (!buffer.length || buffer.length > maxBytes) {
      console.warn('[video-faststart] downloaded source too large or empty', {
        jobId: options.jobId,
        size: buffer.length,
        maxBytes,
      });
      return null;
    }

    tempDir = await mkdtemp(path.join(tmpdir(), 'mv-faststart-'));
    const inputPath = path.join(tempDir, 'source.mp4');
    const outputPath = path.join(tempDir, 'faststart.mp4');
    await writeFile(inputPath, buffer);
    const executableFfmpegPath = await ensureExecutableFfmpegPathFn(ffmpegPath);
    await runFastStartFn(executableFfmpegPath, inputPath, outputPath);
    const optimized = await readFile(outputPath);
    if (!optimized.length) return null;

    const upload = options.idempotentOutput
      ? await storeWanRecoveredVideo(options, outputPath, optimized.length)
      : await uploadFileBufferFn({
        data: optimized,
        mime: 'video/mp4',
        userId: options.userId ?? undefined,
        prefix: 'renders',
        fileName: `${options.jobId}-faststart.mp4`,
        cacheControl: 'public, max-age=5184000, immutable',
        ...(options.ownedPrivateOutput ? ownedPrivateVideoWriteOptions(options.userId) : {}),
      });
    const uploadedUrl = normalizeMediaUrl(upload.url) ?? upload.url;
    if (options.userId && options.onVideoMediaFacts && (!('created' in upload) || upload.created)) {
      const probe = await (dependencies.probeVideoFileFn ?? probeGeneratedVideoFile)(outputPath).catch(() => null);
      publishVideoFacts(probe, { url: uploadedUrl, sha256: createHash('sha256').update(optimized).digest('hex'),
        sizeBytes: optimized.length }, options.onVideoMediaFacts);
    }
    return uploadedUrl;
  } catch (error) {
    console.warn('[video-faststart] failed', { jobId: options.jobId, error });
    return null;
  } finally {
    if (headerTimeout) clearTimeout(headerTimeout);
    if (bodyTimeout) clearTimeout(bodyTimeout);
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}
