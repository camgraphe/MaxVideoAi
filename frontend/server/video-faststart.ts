import { createHash } from 'node:crypto';
import type { VideoProbeResult } from '@/lib/generated-video-media-facts';
import { GENERATED_VIDEO_PROBE_TIMEOUT_MS, probeGeneratedVideoFile, publishVideoFacts, type GeneratedVideoFactsCallback } from './media/generated-video-facts';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { normalizeMediaUrl } from '@/lib/media';
import { ensureExecutableFfmpegPath } from '@/server/ffmpeg-runtime';
import { isStorageConfigured, uploadFileBuffer } from '@/server/storage';
import { copyProviderVideoOriginal, qualifyPrivateVideoOriginal } from './provider-video-original-copy';
import { ownedPrivateVideoWriteOptions } from './owned-private-video-output';
import { existingWanRecoveredVideo, storeWanRecoveredVideo } from './wan-recovered-video-storage';

type EnsureFastStartVideoOptions = {
  jobId: string;
  userId?: string | null;
  videoUrl: string;
  idempotentOutput?: boolean;
  ownedPrivateOutput?: boolean;
  onVideoMediaFacts?: GeneratedVideoFactsCallback;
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
const PRIVATE_REMUX_TIMEOUT_MS = 15_000;
const PRIVATE_UPLOAD_TIMEOUT_MS = 60_000;

type TransferPhase = 'headers' | 'body' | 'remux' | 'validation' | 'upload';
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

async function runFastStart(ffmpegPath: string, inputPath: string, outputPath: string, privateMp4?: { timeoutMs: number }): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const inputOptions = privateMp4 ? ['-xerror', '-protocol_whitelist', 'file,pipe', '-format_whitelist', 'mov'] : [];
    const args = ['-y', ...inputOptions, '-i', inputPath, '-c', 'copy', '-movflags', '+faststart', outputPath];
    const limits = privateMp4 ? { timeout: privateMp4.timeoutMs, killSignal: 'SIGKILL' as const } : {};
    execFile(ffmpegPath, args, limits, (error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

/** Small private downloads must match their declared size without allocating for excess incoming bytes. */
async function readDeclaredPrivateVideo(response: Response, length: number): Promise<Buffer> {
  if (!response.body || !Number.isSafeInteger(length) || length <= 0) throw new Error('Invalid video length.');
  const bytes = Buffer.allocUnsafe(length);
  let offset = 0;
  const reader = response.body.getReader();
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      if (chunk.value.byteLength > length - offset) throw new Error('Video exceeds declared length.');
      bytes.set(chunk.value, offset);
      offset += chunk.value.byteLength;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  if (offset !== length) throw new Error('Video download is incomplete.');
  return bytes;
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
  const uploadController = new AbortController();
  let deadline: ReturnType<typeof setTimeout> | undefined;
  let phase: TransferPhase = 'headers';
  let phaseTimeoutMs = DOWNLOAD_HEADER_TIMEOUT_MS;
  let phaseStartedAt = Date.now();
  function beginPhase(next: TransferPhase, timeoutMs: number, abort?: AbortController, sizeBytes?: number) {
    clearTimeout(deadline);
    phase = next;
    phaseTimeoutMs = timeoutMs;
    phaseStartedAt = Date.now();
    deadline = abort ? setTimeout(() => abort.abort(), timeoutMs) : undefined;
    if (options.ownedPrivateOutput) {
      console.info('[video-faststart] private copy', { jobId: options.jobId, phase, timeoutMs, sizeBytes });
    }
  }
  const startValidation = (bytes: number) => beginPhase('validation', GENERATED_VIDEO_PROBE_TIMEOUT_MS, undefined, bytes);
  const startUpload = (bytes: number) => {
    if (!options.ownedPrivateOutput) return undefined;
    beginPhase('upload', PRIVATE_UPLOAD_TIMEOUT_MS, uploadController, bytes);
    return uploadController.signal;
  };
  let tempDir: string | null = null;
  try {
    beginPhase('headers', DOWNLOAD_HEADER_TIMEOUT_MS, controller);
    const response = await fetchFn(sourceUrl, { cache: 'no-store', signal: controller.signal });
    clearTimeout(deadline);
    const contentType = response.headers.get('content-type');
    // A provider URL ending in .mp4 can serve an HTML/JSON outage page or an incomplete byte range.
    const rejectedPrivateResponse = options.ownedPrivateOutput && (
      response.status !== 200 || response.headers.has('content-range') ||
      /^(?:text\/|application\/(?:[\w.+-]*\+)?(?:json|xml)\b)/i.test(contentType ?? '')
    );
    if (!response.ok || rejectedPrivateResponse || !isMp4Url(sourceUrl, contentType)) {
      if (options.ownedPrivateOutput) await response.body?.cancel().catch(() => undefined);
      console.warn('[video-faststart] source response unavailable', {
        jobId: options.jobId, phase, timeoutMs: phaseTimeoutMs, status: response.status,
      });
      return null;
    }

    const lengthHeader = response.headers.get('content-length');
    const declaredLength = Number(lengthHeader);
    const maxBytes = getMaxBytes();
    beginPhase('body', DOWNLOAD_BODY_TIMEOUT_MS, controller, lengthHeader && Number.isSafeInteger(declaredLength) ? declaredLength : undefined);
    if (!ffmpegPath || !lengthHeader || !Number.isFinite(declaredLength) || declaredLength > maxBytes) {
      return await (dependencies.copyProviderVideoOriginalFn ?? copyProviderVideoOriginal)(response,
        options.ownedPrivateOutput ? { ...options, onDownloadComplete: startValidation, onUploadStart: startUpload } : options);
    }

    const buffer = options.ownedPrivateOutput
      ? await readDeclaredPrivateVideo(response, declaredLength)
      : Buffer.from(await response.arrayBuffer());
    clearTimeout(deadline);
    if (options.idempotentOutput && buffer.length !== declaredLength) return null;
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
    const probeVideo = dependencies.probeVideoFileFn ?? probeGeneratedVideoFile;
    let uploadBytes: Buffer;
    let uploadPath = outputPath;
    let verified: VideoProbeResult | null = null;
    try {
      if (options.ownedPrivateOutput) beginPhase('remux', PRIVATE_REMUX_TIMEOUT_MS);
      const executable = await ensureExecutableFfmpegPathFn(ffmpegPath);
      await runFastStartFn(executable, inputPath, outputPath, options.ownedPrivateOutput ? { timeoutMs: PRIVATE_REMUX_TIMEOUT_MS } : undefined);
      uploadBytes = await readFile(outputPath);
      if (!uploadBytes.length) throw new Error('Empty remux.');
      if (options.ownedPrivateOutput) {
        startValidation(uploadBytes.length);
        verified = await qualifyPrivateVideoOriginal(outputPath, probeVideo);
      }
    } catch (error) {
      if (!options.ownedPrivateOutput) throw error;
      const elapsedMs = Date.now() - phaseStartedAt;
      const timedOut = error instanceof Error && 'signal' in error && error.signal === 'SIGKILL'
        && elapsedMs >= PRIVATE_REMUX_TIMEOUT_MS;
      console.warn('[video-faststart] private remux unavailable', {
        jobId: options.jobId, phase, timeoutMs: phaseTimeoutMs, elapsedMs, timedOut: timedOut || undefined,
      });
      // Validate the completed source separately if remuxing or verifying the remuxed file failed.
      startValidation(buffer.length);
      verified = await qualifyPrivateVideoOriginal(inputPath, probeVideo);
      uploadBytes = buffer;
      uploadPath = inputPath;
    }
    const signal = startUpload(uploadBytes.length);
    const upload = options.idempotentOutput
      ? await storeWanRecoveredVideo(options, uploadPath, uploadBytes.length)
      : await uploadFileBufferFn({
        data: uploadBytes,
        mime: 'video/mp4',
        userId: options.userId ?? undefined,
        prefix: 'renders',
        fileName: `${options.jobId}-${uploadPath === inputPath ? 'original' : 'faststart'}.mp4`,
        cacheControl: 'public, max-age=5184000, immutable',
        ...(options.ownedPrivateOutput ? ownedPrivateVideoWriteOptions(options.userId) : {}),
        signal,
      });
    clearTimeout(deadline);
    const uploadedUrl = normalizeMediaUrl(upload.url) ?? upload.url;
    if (options.userId && options.onVideoMediaFacts && (!('created' in upload) || upload.created)) {
      const probe = verified ?? await probeVideo(uploadPath).catch(() => null);
      publishVideoFacts(probe, { url: uploadedUrl, sha256: createHash('sha256').update(uploadBytes).digest('hex'),
        sizeBytes: uploadBytes.length }, options.onVideoMediaFacts);
    }
    return uploadedUrl;
  } catch (error) {
    if (options.ownedPrivateOutput) {
      console.warn('[video-faststart] private copy failed', {
        jobId: options.jobId, phase, timeoutMs: phaseTimeoutMs, elapsedMs: Date.now() - phaseStartedAt,
        timedOut: controller.signal.aborted || uploadController.signal.aborted || undefined,
      });
    } else {
      console.warn('[video-faststart] failed', { jobId: options.jobId, error });
    }
    return null;
  } finally {
    clearTimeout(deadline);
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}
