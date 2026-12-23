import { isPlaceholderThumbnail } from './thumbnail-placeholder';
import type { MediaReadAccess } from './media-read-access';

export type LibraryImageMedia = MediaReadAccess & {
  url: string;
  thumbUrl?: string | null;
  kind?: 'image' | 'video' | 'audio' | null;
  mime?: string | null;
};

/** Kind is authoritative; MIME and extension support older API responses. */
export function isLibraryImageAsset(asset: LibraryImageMedia): boolean {
  if (asset.kind) return asset.kind === 'image';
  const mime = asset.mime?.toLowerCase();
  if (mime?.startsWith('image/')) return true;
  if (mime?.startsWith('video/') || mime?.startsWith('audio/')) return false;
  return /\.(png|jpe?g|webp|gif|avif)(?:[?#].*)?$/i.test(asset.url);
}

/** A thumbnail role must not conceal an original-resource or AV read. */
export function hasStoredLibraryThumbnail(asset: LibraryImageMedia, purpose: 'display' | 'persist' = 'display'): boolean {
  if (
    !asset.thumbUrl ||
    isPlaceholderThumbnail(asset.thumbUrl) ||
    /\.(mp4|webm|mov|m4v|avi|mkv|mp3|wav|m4a|ogg|flac|aac)(?:[?#]|$)/i.test(asset.thumbUrl)
  ) return false;
  try {
    const base = 'https://library.invalid';
    const thumb = new URL(asset.thumbUrl, base);
    const original = new URL(asset.url, base);
    // Local reference pickers can provide an inline poster. Never persist one as an output URL.
    const inlineImage = purpose === 'display' && thumb.protocol === 'data:'
      && /^image\/(?:png|jpeg|webp|gif|avif|svg\+xml)(?:;charset=[a-z0-9._-]+)?(?:;base64)?,./i.test(thumb.pathname);
    if (!inlineImage && !/^https?:$/.test(thumb.protocol)) return false;
    return thumb.origin + thumb.pathname !== original.origin + original.pathname;
  } catch {
    return false;
  }
}
