import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { type MediaFacts } from '@/lib/media-identity';
import { probeMediaBuffer } from '@/server/media/detect-has-audio';
import { type GeneratedVideoFacts } from '@/lib/generated-video-media-facts';
import { measureGeneratedVideoBuffer } from '@/server/media/generated-video-facts';
import { extractStorageKeyFromUrl, uploadFileBuffer, uploadImageToStorage } from '@/server/storage';
import { privateMediaStorageScopeForKey } from '@/server/private-media-storage';
import { createOwnedMediaReadUrl } from '@/server/owned-media-read-access';
import { createUploadImageThumbnail, createUploadVideoThumbnail } from '@/server/upload-thumbnails';
import { inferMimeFromUrl, type MediaKind } from '../media-library-records';

// A provider may return an error document with 200 and an image content type.
// Decode the first frame before the first write, but always store the original bytes.
async function verifiedImageMime(data: Buffer) {
  try {
    const input = sharp(data, { limitInputPixels: 100_000_000, failOn: 'error', page: 0, pages: 1 });
    const { format, compression, width, height } = await input.metadata();
    if (width && height && ['png', 'jpeg', 'webp', 'gif', 'tiff', 'avif', 'heif'].includes(format)) {
      await input.resize(1, 1, { fit: 'fill' }).raw().toBuffer();
      return format === 'heif' && compression === 'av1' ? 'image/avif' : `image/${format}`;
    }
  } catch {
    // Never return decoder details or part of the private response to the caller.
  }
  throw new Error('INVALID_IMAGE');
}

export async function copyRemoteMedia(params: {
  userId: string;
  url: string;
  kind: MediaKind;
  mimeType?: string | null;
  fileName?: string | null;
  createThumbnail?: boolean;
  ownedGeneratedVideo?: { mediaFacts: GeneratedVideoFacts | null };
}, dependencies: { uploadImage?: typeof uploadImageToStorage } = {}): Promise<{ sourceSha256?: string; mediaFacts?: GeneratedVideoFacts | MediaFacts | null; url: string; thumbUrl: string | null; mimeType: string | null; width: number | null; height: number | null; sizeBytes: number | null }> {
  const sourceUrl = await createOwnedMediaReadUrl({ url: params.url, userId: params.userId });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  let response: Response;
  try {
    response = await fetch(sourceUrl, { signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
  if (!response.ok) {
    throw new Error(`FETCH_FAILED:${response.status}`);
  }
  let mimeType = response.headers.get('content-type') ?? params.mimeType ?? inferMimeFromUrl(params.url, params.kind);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (!buffer.length) throw new Error('EMPTY_MEDIA');
  if (params.kind === 'image') {
    mimeType = await verifiedImageMime(buffer);
    const upload = await (dependencies.uploadImage ?? uploadImageToStorage)({
      data: buffer,
      mime: mimeType,
      userId: params.userId,
      prefix: 'media-assets',
      fileName: params.fileName,
    });
    return {
      sourceSha256: createHash('sha256').update(buffer).digest('hex'),
      url: upload.url,
      thumbUrl: params.createThumbnail ? await createUploadImageThumbnail({
        userId: params.userId, data: buffer, ownedLibraryPoster: true,
      }) : null,
      mimeType: upload.mime,
      width: upload.width,
      height: upload.height,
      sizeBytes: upload.size,
    };
  }
  const audioProbe = params.kind === 'audio'
    ? await probeMediaBuffer(buffer, { mimeType, fileName: params.fileName }).catch(() => null) : null;
  if (audioProbe?.kind === 'audio') mimeType = audioProbe.canonicalMime;
  const upload = await uploadFileBuffer({
    data: buffer,
    mime: mimeType,
    userId: params.userId,
    prefix: 'media-assets',
    // Library labels are display text, not trusted audio filenames (for example, Voice.v2).
    fileName: params.kind === 'audio' ? undefined : params.fileName,
  });
  const mediaFacts = params.kind === 'video' && params.ownedGeneratedVideo
    ? await measureGeneratedVideoBuffer(buffer, upload.url, params.ownedGeneratedVideo.mediaFacts).catch(() => null)
    : audioProbe?.kind === 'audio' ? { source: 'probe' as const, durationSec: audioProbe.durationSec } : null;
  const thumbUrl =
    params.kind === 'video' && params.createThumbnail !== false
      ? await createUploadVideoThumbnail({
          ownedLibraryPoster: true,
          data: buffer,
          userId: params.userId,
          fileName: params.fileName,
        })
      : null;
  return {
    url: upload.url,
    thumbUrl,
    mimeType,
    width: null,
    height: null,
    sizeBytes: buffer.length,
    mediaFacts,
  };
}

export async function createRemoteVideoAssetThumbnail(params: {
  userId: string;
  url: string;
  fileName?: string | null;
}): Promise<string | null> {
  const controller = new AbortController();
  const key = extractStorageKeyFromUrl(params.url);
  if (!key || /[?#]/.test(params.url)) return null;
  const timeout = setTimeout(() => controller.abort(), 30_000);
  try {
    const sourceUrl = await createOwnedMediaReadUrl({ url: params.url, userId: params.userId });
    const response = await fetch(sourceUrl, { signal: controller.signal, redirect: 'error' });
    if (!response.ok) return null;
    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length) return null;
    return createUploadVideoThumbnail({
      data: buffer,
      userId: params.userId,
      fileName: params.fileName,
      privateStorageScope: privateMediaStorageScopeForKey(key),
      ownedLibraryPoster: key.startsWith('media-assets/') || key.startsWith('editorial/'),
    });
  } catch {
    console.warn('[media-library] code=VIDEO_THUMBNAIL_UNAVAILABLE');
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
