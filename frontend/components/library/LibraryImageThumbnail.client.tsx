'use client';

import { useLibraryDisplayAccess } from '@/hooks/useLibraryMediaAccess';
import { isEditorialOwnedMediaUrl, mediaDisplayUrl } from '@/lib/media-read-access';
import { useState } from 'react';
import { isPlaceholderThumbnail } from '@/lib/thumbnail-placeholder';
import { hasStoredLibraryThumbnail, type LibraryImageMedia } from '@/lib/library-image';

/** Display only. Selection and generation retain the caller's original asset. */
export function LibraryImageThumbnail({ asset, alt = '', className, posterOnly = false, originalOnly = false }: {
  asset: LibraryImageMedia;
  alt?: string;
  className?: string;
  posterOnly?: boolean;
  originalOnly?: boolean;
}) {
  const protectedPoster = isEditorialOwnedMediaUrl(asset.thumbUrl) && !asset.thumbnailAccessUrl;
  const { access, refresh, retired } = useLibraryDisplayAccess(asset, protectedPoster);
  const [failedThumbnail, setFailedThumbnail] = useState<string | null>(null);
  const candidate = mediaDisplayUrl(asset.thumbUrl, access.thumbnailAccessUrl);
  const hasPoster = asset.thumbUrl ? hasStoredLibraryThumbnail(asset) : !posterOnly && Boolean(access.thumbnailAccessUrl);
  const thumbnail = !originalOnly && hasPoster && !isPlaceholderThumbnail(candidate) ? candidate : null;
  const availableThumbnail = thumbnail !== failedThumbnail ? thumbnail : null;
  const displaySrc = posterOnly ? availableThumbnail : availableThumbnail ?? mediaDisplayUrl(asset.url, access.accessUrl);
  if (retired || !displaySrc) return null;

  return (
    // Stored thumbnails can be private or signed: never send them to Next Image.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={displaySrc}
      alt={alt}
      className={className}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => { if (!asset.readAccessRef) { if (displaySrc === thumbnail) setFailedThumbnail(thumbnail); return; } void refresh().then(recovered => { if (!recovered && displaySrc === thumbnail) setFailedThumbnail(thumbnail); }); }}
    />
  );
}
