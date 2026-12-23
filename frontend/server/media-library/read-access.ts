import type { LibraryMediaReference } from '@/lib/media-library-organization';
import type { MediaReadAccess } from '@/lib/media-read-access';
import { createOwnedMediaReadUrl } from '@/server/owned-media-read-access';
import { legacyLibraryMediaKeyForUrl, ownedMediaStorageKeyForUrl, type LibraryMediaRole } from '../storage-read';
import { historicalOriginalRole, libraryMediaReadDescriptor, type LibraryReadAsset } from './read-source';

export { libraryMediaReadDescriptor, libraryReadRevision, type LibraryReadAsset } from './read-source';

/** The authenticated library can deliver private uploads and owned generation files. */
export async function createLibraryMediaReadAccess(userId: string, asset: LibraryReadAsset, reference?: LibraryMediaReference): Promise<MediaReadAccess> {
  const descriptor = libraryMediaReadDescriptor(userId, asset, reference);
  if (!descriptor.readAccessRef) return {};
  const read = (url: string, libraryMediaRole?: LibraryMediaRole) =>
    createOwnedMediaReadUrl({ userId, url, expiresInSeconds: 300, libraryMediaRole });
  const readVariant = (url: string | null | undefined, role?: 'thumbnail') => {
    if (!url) return undefined;
    const allowed = asset.source === 'upload' || ownedMediaStorageKeyForUrl({ userId, url })
      || (role && legacyLibraryMediaKeyForUrl({ userId, url, role }));
    return allowed ? read(url, role) : undefined;
  };
  const playback = typeof asset.metadata.playbackVideoUrl === 'string' ? asset.metadata.playbackVideoUrl : null;
  const [accessUrl, thumbnailAccessUrl, previewAccessUrl, playbackAccessUrl] = await Promise.all([
    read(asset.url, historicalOriginalRole(asset)),
    readVariant(asset.thumbUrl, 'thumbnail'),
    readVariant(asset.previewUrl),
    readVariant(playback),
  ]);
  return { ...descriptor, accessUrl, thumbnailAccessUrl, previewAccessUrl, playbackAccessUrl, readAccessExpiresAt: new Date(Date.now() + 300_000).toISOString() };
}
