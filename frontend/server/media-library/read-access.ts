import type { LibraryMediaReference } from '@/lib/media-library-organization';
import type { MediaReadAccess } from '@/lib/media-read-access';
import { createOwnedMediaReadUrl } from '@/server/owned-media-read-access';
import { ownedMediaStorageKeyForUrl } from '@/server/storage-read';
import { libraryMediaReadDescriptor, type LibraryReadAsset } from './read-source';

export { libraryMediaReadDescriptor, libraryReadRevision, type LibraryReadAsset } from './read-source';

/** The authenticated library can deliver private uploads and owned generation files. */
export async function createLibraryMediaReadAccess(userId: string, asset: LibraryReadAsset, reference?: LibraryMediaReference): Promise<MediaReadAccess> {
  const descriptor = libraryMediaReadDescriptor(userId, asset, reference);
  if (!descriptor.readAccessRef) return {};
  const read = (url: string) => createOwnedMediaReadUrl({ userId, url, expiresInSeconds: 300 });
  const readVariant = (url: string | null | undefined) =>
    url && (asset.source === 'upload' || ownedMediaStorageKeyForUrl({ userId, url })) ? read(url) : undefined;
  const playback = typeof asset.metadata.playbackVideoUrl === 'string' ? asset.metadata.playbackVideoUrl : null;
  const [accessUrl, thumbnailAccessUrl, previewAccessUrl, playbackAccessUrl] = await Promise.all([
    read(asset.url),
    readVariant(asset.thumbUrl),
    readVariant(asset.previewUrl),
    readVariant(playback),
  ]);
  return { ...descriptor, accessUrl, thumbnailAccessUrl, previewAccessUrl, playbackAccessUrl, readAccessExpiresAt: new Date(Date.now() + 300_000).toISOString() };
}
