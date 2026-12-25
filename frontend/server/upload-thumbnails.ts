import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';

import sharp from 'sharp';

import { normalizeMediaUrl } from '@/lib/media';
import { ensureExecutableFfmpegPath } from '@/server/ffmpeg-runtime';
import { uploadImageToStorage } from '@/server/storage';
import { ownedPrivateVideoWriteOptions } from './owned-private-video-output';
import type { PrivateMediaStorageScope } from '@/server/private-media-storage';

const requireForRuntime = createRequire(import.meta.url);
const DEFAULT_MAX_DIMENSION = Number.parseInt(process.env.UPLOAD_THUMB_MAX_DIMENSION ?? '640', 10);
const DEFAULT_IMAGE_QUALITY = Number.parseInt(process.env.UPLOAD_THUMB_IMAGE_QUALITY ?? '76', 10);

let resolvedFfmpegPath: string | null | undefined;

type UploadThumbnailParams = {
  data: Buffer;
  userId?: string | null;
  fileName?: string | null;
  acl?: string | null;
  cacheControl?: string;
  privateStorageScope?: PrivateMediaStorageScope;
  ownedLibraryPoster?: boolean;
  beforeUpload?: (key: string) => Promise<void>;
  signal?: AbortSignal;
};

function thumbnailDestination(params: UploadThumbnailParams) {
  // A plain ACL is insufficient on a bucket that also serves public assets.
  if (params.ownedLibraryPoster && !params.privateStorageScope) return ownedPrivateVideoWriteOptions(params.userId);
  return {
    userId: params.userId ?? undefined,
    prefix: 'user-asset-thumbs',
    privateStorageScope: params.privateStorageScope,
    ...(params.acl !== undefined ? { acl: params.acl } : {}),
    ...(params.cacheControl !== undefined ? { cacheControl: params.cacheControl } : {}),
  };
}

function normalizePositiveInt(value: number, fallback: number): number {
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return Math.max(1, Math.round(value));
}

function baseName(fileName?: string | null): string {
  const raw = fileName?.trim() || 'upload';
  const withoutExtension = raw.replace(/\.[a-zA-Z0-9]{1,10}$/, '') || 'upload';
  return withoutExtension.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/-+/g, '-').slice(0, 80) || 'upload';
}

function getFfmpegPath(): string | null {
  if (resolvedFfmpegPath !== undefined) return resolvedFfmpegPath;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const ffmpeg = requireForRuntime('@ffmpeg-installer/ffmpeg');
    resolvedFfmpegPath =
      typeof ffmpeg === 'string' ? ffmpeg : typeof ffmpeg?.path === 'string' ? ffmpeg.path : null;
  } catch {
    console.warn('[upload-thumbnails] code=FFMPEG_RESOLUTION_FAILED');
    resolvedFfmpegPath = null;
  }
  return resolvedFfmpegPath ?? null;
}

export async function createUploadImageThumbnail(params: UploadThumbnailParams): Promise<string | null> {
  if (!params.data.length) return null;

  try {
    const maxDimension = normalizePositiveInt(DEFAULT_MAX_DIMENSION, 640);
    const quality = normalizePositiveInt(DEFAULT_IMAGE_QUALITY, 76);
    const thumb = await sharp(params.data, { failOn: 'none' })
      .rotate()
      .resize({
        width: maxDimension,
        height: maxDimension,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality })
      .toBuffer();

    const upload = await uploadImageToStorage({
      data: thumb,
      mime: 'image/webp',
      ...thumbnailDestination(params),
      fileName: `${baseName(params.fileName)}-thumb.webp`,
      beforeUpload: params.beforeUpload,
      ...(params.signal ? { signal: params.signal } : {}),
    });

    return normalizeMediaUrl(upload.url) ?? upload.url;
  } catch {
    console.warn('[upload-thumbnails] code=IMAGE_THUMBNAIL_FAILED');
    return null;
  }
}

type VideoThumbnailParams = UploadThumbnailParams & { decodeVp9Alpha?: boolean };

export async function renderUploadVideoThumbnail(params: Pick<VideoThumbnailParams, 'data' | 'signal' | 'decodeVp9Alpha'>) {
  if (!params.data.length) return null;

  const ffmpegPath = getFfmpegPath();
  if (!ffmpegPath) return null;
  const executableFfmpegPath = await ensureExecutableFfmpegPath(ffmpegPath);

  const tempDir = await mkdtemp(path.join(tmpdir(), 'mv-upload-thumb-'));
  const inputPath = path.join(tempDir, 'source');
  const outputPath = path.join(tempDir, params.decodeVp9Alpha ? 'thumb.png' : 'thumb.jpg');

  try {
    await writeFile(inputPath, params.data);
    await runFfmpeg(executableFfmpegPath, inputPath, outputPath, params.signal, params.decodeVp9Alpha);
    const thumb = await readFile(outputPath);
    if (!thumb.length) return null;
    if (params.decodeVp9Alpha) {
      const quality = normalizePositiveInt(DEFAULT_IMAGE_QUALITY, 76);
      const data = await sharp(thumb).webp({ quality }).toBuffer();
      return { data, mime: 'image/webp', extension: 'webp' } as const;
    }
    return { data: thumb, mime: 'image/jpeg', extension: 'jpg' } as const;
  } finally {
    await rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function createUploadVideoThumbnail(params: VideoThumbnailParams): Promise<string | null> {
  try {
    const thumb = await renderUploadVideoThumbnail(params);
    if (!thumb) return null;
    const upload = await uploadImageToStorage({
      data: thumb.data,
      mime: thumb.mime,
      ...thumbnailDestination(params),
      fileName: `${baseName(params.fileName)}-thumb.${thumb.extension}`,
      beforeUpload: params.beforeUpload,
      ...(params.signal ? { signal: params.signal } : {}),
    });

    return normalizeMediaUrl(upload.url) ?? upload.url;
  } catch {
    console.warn('[upload-thumbnails] code=VIDEO_THUMBNAIL_FAILED');
    return null;
  }
}

async function runFfmpeg(ffmpegPath: string, inputPath: string, outputPath: string, signal?: AbortSignal, decodeVp9Alpha = false) {
  // The native VP9 decoder can show the original scene behind WebM's separate alpha plane.
  const decoder = decodeVp9Alpha ? ['-c:v', 'libvpx-vp9'] : [];
  const scale = 'scale=640:640:force_original_aspect_ratio=decrease';
  const frame = decodeVp9Alpha
    ? [`${scale},format=rgba`]
    : [`${scale}:out_range=full,format=yuvj420p`, '-q:v', '4'];
  // Very short clips can exit successfully without producing a frame at 750 ms.
  for (const seek of ['0.75', '0']) {
    signal?.throwIfAborted();
    const args = ['-y', '-ss', seek, ...decoder, '-i', inputPath, '-frames:v', '1', '-vf', ...frame, outputPath];
    await new Promise<void>((resolve, reject) => {
      execFile(ffmpegPath, args, { timeout: 30_000, signal }, error => error ? reject(error) : resolve());
    });
    if ((await stat(outputPath).catch(() => null))?.size) return;
  }
  throw new Error('VIDEO_FRAME_UNAVAILABLE');
}

const MAX_VIDEO_THUMBNAIL_BYTES = 10 * 1024 * 1024;

export async function createVideoThumbnailFromFile(params: {
  path: string;
  userId?: string | null;
  fileName?: string | null;
}): Promise<string | null> {
  if (!params.path) return null;

  const ffmpegPath = getFfmpegPath();
  if (!ffmpegPath) return null;
  const executableFfmpegPath = await ensureExecutableFfmpegPath(ffmpegPath);

  const tempDir = await mkdtemp(path.join(tmpdir(), 'mv-upload-thumb-'));
  const outputPath = path.join(tempDir, 'thumb.jpg');

  try {
    await runFfmpeg(executableFfmpegPath, params.path, outputPath);
    const outputStat = await stat(outputPath);
    if (outputStat.size <= 0 || outputStat.size > MAX_VIDEO_THUMBNAIL_BYTES) return null;
    const thumb = await readFile(outputPath);
    if (!thumb.length || thumb.length > MAX_VIDEO_THUMBNAIL_BYTES) return null;

    const upload = await uploadImageToStorage({
      data: thumb,
      mime: 'image/jpeg',
      userId: params.userId ?? undefined,
      prefix: 'user-asset-thumbs',
      fileName: `${baseName(params.fileName)}-thumb.jpg`,
    });

    return normalizeMediaUrl(upload.url) ?? upload.url;
  } catch (error) {
    console.warn('[upload-thumbnails] failed to create local video thumbnail', {
      fileName: params.fileName ?? null,
      error,
    });
    return null;
  } finally {
    await rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}
