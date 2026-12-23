import { createHash } from 'node:crypto';
import { legacyLibraryImageKeyForUrl, type LibraryImageRole } from '../storage-read';
import type { LibraryMediaReference } from '@/lib/media-library-organization';
import type { MediaAssetRecord } from '@/server/media-library-records';
import type { MediaReadAccess } from '@/lib/media-read-access';
import { createOwnedMediaReadUrl } from '@/server/owned-media-read-access';
import { extractStorageKeyFromUrl, ownedMediaStorageKeyForUrl } from '@/server/storage';

export function libraryReadRevision(asset: Pick<MediaAssetRecord, 'url' | 'thumbUrl' | 'previewUrl' | 'metadata'>): string {
  return 'ra_' + createHash('sha256').update(JSON.stringify([asset.url, asset.thumbUrl ?? null, asset.previewUrl ?? null, asset.metadata.playbackVideoUrl ?? null])).digest('hex');
}

export type LibraryReadAsset = Pick<MediaAssetRecord, 'id' | 'publicId' | 'kind' | 'source' | 'url' | 'thumbUrl' | 'previewUrl' | 'metadata'>;

function canGrantLibraryRead(userId: string, asset: LibraryReadAsset, reference?: LibraryMediaReference): boolean {
  if (asset.source === 'upload') {
    return Boolean(extractStorageKeyFromUrl(asset.url) || ownedMediaStorageKeyForUrl({ userId, url: asset.url }));
  }
  if (asset.kind === 'image' && (asset.source === 'saved_job_output' || asset.source === 'character')
    && legacyLibraryImageKeyForUrl({ userId, url: asset.url, role: 'original' })) return true;
  const ownedImport = (asset.source === 'angle' && asset.kind === 'image')
    || (asset.source === 'import' && (asset.kind === 'image' || asset.kind === 'video'));
  if (asset.source !== 'saved_job_output' && !ownedImport) return false;
  if (ownedMediaStorageKeyForUrl({ userId, url: asset.url })) return true;

  // Older ready outputs can have a provider original and private local variants.
  // Keep the original unchanged. Only sign independently verified owned variants.
  if (reference?.type !== 'job-output' || reference.kind !== 'video' || asset.kind !== 'video'
    || asset.source !== 'saved_job_output' || !asset.thumbUrl || !ownedMediaStorageKeyForUrl({ userId, url: asset.thumbUrl })) return false;
  try {
    const url = new URL(asset.url);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && !url.hash
      && (url.hostname === 'fal.media' || url.hostname.endsWith('.fal.media'));
  } catch {
    return false;
  }
}

/** The authenticated library can deliver private uploads and owned generation files. */
export async function createLibraryMediaReadAccess(userId: string, asset: LibraryReadAsset, reference?: LibraryMediaReference): Promise<MediaReadAccess> {
  const descriptor = libraryMediaReadDescriptor(userId, asset, reference);
  if (!descriptor.readAccessRef) return {};
  const read = (url: string, libraryImageRole?: LibraryImageRole) =>
    createOwnedMediaReadUrl({ userId, url, expiresInSeconds: 300, libraryImageRole });
  const readVariant = (url: string | null | undefined, role?: 'thumbnail') => {
    if (!url) return undefined;
    const allowed = asset.source === 'upload' || ownedMediaStorageKeyForUrl({ userId, url })
      || (role && legacyLibraryImageKeyForUrl({ userId, url, role }));
    return allowed ? read(url, role) : undefined;
  };
  const playback = typeof asset.metadata.playbackVideoUrl === 'string' ? asset.metadata.playbackVideoUrl : null;
  const [accessUrl, thumbnailAccessUrl, previewAccessUrl, playbackAccessUrl] = await Promise.all([
    read(asset.url, asset.kind === 'image' ? 'original' : undefined),
    readVariant(asset.thumbUrl, 'thumbnail'),
    readVariant(asset.previewUrl),
    readVariant(playback),
  ]);
  return { ...descriptor, accessUrl, thumbnailAccessUrl, previewAccessUrl, playbackAccessUrl, readAccessExpiresAt: new Date(Date.now() + 300_000).toISOString() };
}

/** Same canonical descriptor for browse, renewal and successful upload serialization. */
export function libraryMediaReadDescriptor(userId: string, asset: LibraryReadAsset, reference?: LibraryMediaReference): MediaReadAccess {
  if (!canGrantLibraryRead(userId, asset, reference)) return {};
  const sourceRef = reference ?? { type: asset.publicId ? 'asset' : 'legacy', assetId: asset.publicId ?? asset.id, kind: asset.kind };
  const readAccessRef: LibraryMediaReference = sourceRef.type === 'job-output'
    ? { type: sourceRef.type, jobId: sourceRef.jobId, outputId: sourceRef.outputId, kind: sourceRef.kind }
    : { type: sourceRef.type, assetId: sourceRef.assetId, kind: sourceRef.kind };
  return { readAccessOwnerId: userId, readAccessRef, readAccessRevision: libraryReadRevision(asset) };
}
