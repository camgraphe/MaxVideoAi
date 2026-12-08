import { createHash } from 'node:crypto';
import { createOwnedMediaReadUrl } from '@/server/owned-media-read-access';
import { headerValue, openPublicHttpsResponse } from '@/server/public-media-transport';
import { getStorageObjectMetadata, ownedMediaStorageKeyForUrl, uploadFileBufferToKey } from '@/server/storage';
import type { MarketingMediaFile } from '@/lib/marketing-media';
import { verifyPublicMediaHttp, type PublicMediaExpectation } from '@/server/media/public-http-readiness';
import { GALLERY_HOVER_PROFILE } from '@/lib/gallery-hover-preview';
import { encodeGalleryHoverPreview, HOVER_PREVIEW_PREPARATION_MS } from './hover-preview';
import { MarketingMediaError, type CopiedMarketingMediaFile, type MarketingCopyPlan } from './snapshot';

export type MarketingFileContext = {
  copyId: string;
  ownerId: string | null;
  remainingBytes: number;
  signal: AbortSignal;
  prepareHoverPreview?: boolean;
  hoverPreviewDeadline?: number;
  expected?: Pick<MarketingMediaFile, 'mime' | 'sizeBytes' | 'sha256'>;
};
export const MAX_MARKETING_FILE_BYTES = 256 * 1024 ** 2;
export const MARKETING_MIME_EXTENSIONS: Readonly<Record<string, string>> = {
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/mp4': 'm4a',
  'audio/ogg': 'ogg',
};
type Dependencies = {
  readUrl: (input: { url: string; userId: string | null }) => Promise<string>;
  open: typeof openPublicHttpsResponse;
  put: typeof uploadFileBufferToKey;
  encodeHoverPreview: typeof encodeGalleryHoverPreview;
  verify: (url: string, expected: PublicMediaExpectation, signal: AbortSignal) => Promise<boolean>;
};
const defaults: Dependencies = {
  readUrl: (input) =>
    input.userId && ownedMediaStorageKeyForUrl({ url: input.url, userId: input.userId })
      ? createOwnedMediaReadUrl(input)
      : Promise.resolve(input.url),
  open: openPublicHttpsResponse,
  encodeHoverPreview: encodeGalleryHoverPreview,
  put: async (input) => {
    try {
      return await uploadFileBufferToKey({ ...input, conditionalCreate: true });
    } catch (error) {
      if ((error as { context?: { code?: string } }).context?.code !== 'precondition-conflict') throw error;
      const metadata = await getStorageObjectMetadata(input.key, input.signal);
      if (metadata.size !== input.data.length || metadata.mime?.split(';')[0] !== input.mime) throw error;
      const { buildPublicStorageUrl } = await import('@/server/storage');
      return { key: input.key, url: buildPublicStorageUrl(input.key) };
    }
  },
  verify: async (url, expected, signal) => {
    await verifyPublicMediaHttp(url, expected, { signal });
    return true;
  },
};

async function prepareHoverPreview(
  data: Buffer,
  original: MarketingMediaFile,
  context: MarketingFileContext,
  dependencies: Dependencies,
): Promise<MarketingMediaFile | undefined> {
  const availableMs = (context.hoverPreviewDeadline ?? Infinity) - Date.now();
  if (availableMs < HOVER_PREVIEW_PREPARATION_MS || context.signal.aborted) return undefined;

  const signal = AbortSignal.any([context.signal, AbortSignal.timeout(HOVER_PREVIEW_PREPARATION_MS)]);
  try {
    const encoded = await dependencies.encodeHoverPreview(data, signal);
    if (!encoded?.length || encoded.length > GALLERY_HOVER_PROFILE.maxBytes) return undefined;
    signal.throwIfAborted();
    const sha256 = createHash('sha256').update(encoded).digest('hex');
    const mime = 'video/mp4';
    const key = `marketing-media/${context.copyId}/${GALLERY_HOVER_PROFILE.version}/${sha256}.mp4`;
    const stored = await dependencies.put({ key, data: encoded, mime, cacheControl: 'public, max-age=31536000, immutable', signal });
    const ready = stored.key === key && await dependencies.verify(stored.url, {
      bytes: encoded.length, mime, prefix: encoded.subarray(0, 32), suffix: encoded.subarray(-32),
    }, signal);
    return ready ? { sourceUrl: original.url, url: stored.url, key, sizeBytes: encoded.length, mime, sha256 } : undefined;
  } catch {
    // The verified original and its regular card preview can still be published.
    return undefined;
  }
}

/** Exact bytes, bounded memory/network, DNS-pinned transport, no personal asset insertion. */
export async function copyMarketingMediaFile(
  file: MarketingCopyPlan['media'][number],
  context: MarketingFileContext,
  overrides: Partial<Dependencies> = {},
): Promise<CopiedMarketingMediaFile> {
  const dependencies = { ...defaults, ...overrides };
  const expected = context.expected;
  const limit = Math.min(MAX_MARKETING_FILE_BYTES, context.remainingBytes, expected?.sizeBytes ?? Infinity);
  const source = await dependencies.readUrl({ url: file.sourceUrl, userId: context.ownerId });
  const signal = AbortSignal.any([context.signal, AbortSignal.timeout(60_000)]);
  const response = await dependencies.open(source, undefined, {
    signal, timeoutMs: 60_000, redirect: expected ? 'error' : undefined,
  });
  const declared = headerValue(response.headers, 'content-length');
  const mime = (headerValue(response.headers, 'content-type') ?? '').split(';')[0].trim().toLowerCase();
  try {
    if (response.statusCode !== 200) throw new MarketingMediaError('A source file could not be copied.');
    if (!MARKETING_MIME_EXTENSIONS[mime] || !mime.startsWith(file.kind + '/'))
      throw new MarketingMediaError('A source file has an unsupported media type.');
    const changed = () => new MarketingMediaError('A source file does not match the manifest MIME, size or hash.', 409);
    if (expected && (mime !== expected.mime || (declared !== null && Number(declared) !== expected.sizeBytes)))
      throw changed();
    if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > limit))
      throw new MarketingMediaError('A source file exceeds the copy size limit.');
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const chunk of response.body) {
      signal.throwIfAborted();
      size += chunk.byteLength;
      if (size > limit) throw new MarketingMediaError('A source file is too large to copy.');
      chunks.push(Buffer.from(chunk));
    }
    if (!size || (declared !== null && Number(declared) !== size))
      throw new MarketingMediaError('A source file download is incomplete.');
    const data = Buffer.concat(chunks);
    const sha256 = createHash('sha256').update(data).digest('hex');
    if (expected && (size !== expected.sizeBytes || sha256 !== expected.sha256)) throw changed();
    signal.throwIfAborted();
    const key = `marketing-media/${context.copyId}/${sha256}.${MARKETING_MIME_EXTENSIONS[mime]}`;
    const stored = await dependencies.put({
      key,
      data,
      mime,
      cacheControl: 'public, max-age=31536000, immutable',
      signal,
    });
    if (!(await dependencies.verify(stored.url, {
      bytes: size, mime, prefix: data.subarray(0, 32), suffix: data.subarray(Math.max(0, size - 32)),
    }, signal)))
      throw new MarketingMediaError('The copied file is not publicly readable yet. Retry the copy.');
    const copy: CopiedMarketingMediaFile = { sourceUrl: file.sourceUrl, url: stored.url, key: stored.key, sizeBytes: size, mime, sha256 };
    if (context.prepareHoverPreview && file.role === 'original' && file.kind === 'video') {
      const hoverPreview = await prepareHoverPreview(data, copy, context, dependencies);
      if (hoverPreview) copy.hoverPreview = hoverPreview;
    }
    return copy;
  } finally {
    response.cancel?.();
  }
}
