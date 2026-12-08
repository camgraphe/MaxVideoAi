import type { LibraryMediaReference } from './media-library-organization';
/** Response-only read grants. Canonical URL/ref identity must never use these fields. */
export type MediaReadAccess = {
  readAccessOwnerId?: string;
  readAccessRef?: LibraryMediaReference;
  readAccessRevision?: string;
  readAccessExpiresAt?: string;
  accessUrl?: string;
  thumbnailAccessUrl?: string;
  previewAccessUrl?: string;
  playbackAccessUrl?: string;
};

export type JobMediaReadAccess = MediaReadAccess & {
  lastFrameReadAccess?: MediaReadAccess;
};

export const EDITORIAL_OWNED_MEDIA_PREFIX = 'editorial/drafts/owned-media/by-content';

/** A public-shaped canonical URL is an identity only for protected editorial objects. */
export function isEditorialOwnedMediaUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const path = new URL(url, 'https://maxvideoai.com').pathname;
    return decodeURIComponent(path).includes(`/${EDITORIAL_OWNED_MEDIA_PREFIX}/`);
  } catch {
    return false;
  }
}

export function mediaDisplayUrl(canonical?: string | null, grant?: string): string | undefined {
  return grant ?? (isEditorialOwnedMediaUrl(canonical) ? undefined : canonical ?? undefined);
}
