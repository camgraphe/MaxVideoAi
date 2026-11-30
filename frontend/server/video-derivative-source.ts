import { normalizeMediaUrl } from '@/lib/media';
import { createSignedDownloadUrl, extractStorageKeyFromUrl, ownedMediaStorageKeyForUrl } from './storage-read';

const PRIVATE_THUMBNAIL_MAX_BYTES = 120 * 1024 * 1024;
export const PRIVATE_DERIVATIVE_WRITE = { acl: null, cacheControl: 'private, no-store' } as const;

function derivativeSource(url: string, userId?: string | null) {
  const canonical = normalizeMediaUrl(url) ?? url;
  if (!extractStorageKeyFromUrl(canonical)) return { url: canonical, ownedKey: null };
  // A URL supplied by another path is not an authorization to process private media.
  const unsigned = new URL(canonical);
  unsigned.search = '';
  unsigned.hash = '';
  const ownedKey = userId ? ownedMediaStorageKeyForUrl({ url: unsigned.href, userId }) : null;
  return { url: unsigned.href, ownedKey };
}

/** Keep range reads available to ffprobe without ever persisting the short-lived GET URL. */
export async function probeVideoDerivativeDimensions(
  url: string,
  userId: string | null,
  probe: (url: string) => Promise<{ width: number; height: number } | null>,
) {
  const source = derivativeSource(url, userId);
  const measured = await probe(source.url);
  if (measured || !source.ownedKey) return measured;
  return probe(await createSignedDownloadUrl(source.ownedKey, { expiresInSeconds: 300 }));
}

export async function readVideoDerivativeSource(input: {
  url: string;
  userId?: string | null;
  signal: AbortSignal;
  maxBytes?: number;
  mp4Only?: boolean;
}) {
  const source = derivativeSource(input.url, input.userId);
  const options = { cache: 'no-store', signal: input.signal } as const;
  let response = await fetch(source.url, options);
  const privateRead = Boolean(source.ownedKey && (response.status === 401 || response.status === 403));
  if (privateRead && source.ownedKey) {
    await response.body?.cancel();
    const grant = await createSignedDownloadUrl(source.ownedKey, { expiresInSeconds: 300 });
    response = await fetch(grant, { ...options, redirect: 'error' });
  }
  const maxBytes = input.maxBytes ?? (privateRead ? PRIVATE_THUMBNAIL_MAX_BYTES : Infinity);
  const mp4 = response.headers.get('content-type')?.toLowerCase().includes('video/mp4')
    || new URL(source.url).pathname.toLowerCase().endsWith('.mp4');
  if (!response.ok || !response.body || (input.mp4Only && !mp4)
    || Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel();
    return null;
  }
  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
    }
  } finally {
    reader.releaseLock();
  }
  return size ? { bytes: Buffer.concat(chunks, size), privateRead } : null;
}
