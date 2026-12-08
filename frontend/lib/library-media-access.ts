import type { JobMediaReadAccess, MediaReadAccess } from './media-read-access';
/** Copy the response-only descriptors into presentation models without changing the source URLs. */
export function jobMediaReadAccessFields(access?: JobMediaReadAccess): JobMediaReadAccess | undefined {
  if (!access?.readAccessRef) return undefined;
  return {
    ...mediaReadAccessFields(access),
    lastFrameReadAccess: access.lastFrameReadAccess ? mediaReadAccessFields(access.lastFrameReadAccess) : undefined,
  };
}

type JobVideoAccessSource = { videoUrl?: string | null; mediaReadAccess?: JobMediaReadAccess };

/** A lease can only accompany the original it belongs to. */
export function mergeJobMediaReadAccess(previous: JobVideoAccessSource, next: JobVideoAccessSource & JobMediaReadAccess): JobMediaReadAccess | undefined {
  const access = next.mediaReadAccess ?? jobMediaReadAccessFields(next);
  return access ?? (!next.videoUrl || next.videoUrl === previous.videoUrl ? previous.mediaReadAccess : undefined);
}

/** Stable authenticated navigation preserves the user's original click/popup gesture. */
export function libraryOriginalAccessHref(asset: MediaReadAccess, action: 'original' | 'download', filename?: string): string | null {
  if (!asset.readAccessRef || !asset.readAccessRevision) return null;
  const params = new URLSearchParams({ reference: JSON.stringify(asset.readAccessRef), revision: asset.readAccessRevision, action });
  if (filename) params.set('filename', filename);
  return `/api/media-library/read-access?${params}`;
}
export function mediaReadAccessFields(asset: MediaReadAccess): MediaReadAccess {
  return { accessUrl: asset.accessUrl, thumbnailAccessUrl: asset.thumbnailAccessUrl, previewAccessUrl: asset.previewAccessUrl,
    playbackAccessUrl: asset.playbackAccessUrl, readAccessOwnerId: asset.readAccessOwnerId, readAccessRef: asset.readAccessRef,
    readAccessRevision: asset.readAccessRevision, readAccessExpiresAt: asset.readAccessExpiresAt };
}
