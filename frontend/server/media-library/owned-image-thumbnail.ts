import { ownedMediaStorageKeyForUrl } from '../storage-read';

/** Imports and Angle may refer to a stored image without going through the upload pipeline. */
export async function prepareOwnedImageThumbnail(userId: string, url: string) {
  const key = ownedMediaStorageKeyForUrl({ userId, url });
  if (!key || /[?#]/.test(url)) return null;
  try {
    const { getStorageObjectBuffer } = await import('../storage');
    const { createUploadImageThumbnail } = await import('../upload-thumbnails');
    const signal = AbortSignal.timeout(10_000);
    const data = await getStorageObjectBuffer(key, { signal, maxBytes: 32 * 1024 * 1024 });
    return await createUploadImageThumbnail({ data, userId, signal, ownedLibraryPoster: true });
  } catch {
    // A missing derivative does not invalidate the original.
    console.warn('[media-library] code=IMAGE_THUMBNAIL_UNAVAILABLE');
    return null;
  }
}
