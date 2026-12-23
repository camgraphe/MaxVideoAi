'use client';

import { useLibraryDisplayAccess } from '@/hooks/useLibraryMediaAccess';
import { isEditorialOwnedMediaUrl, mediaDisplayUrl } from '@/lib/media-read-access';
import { useState, type ReactNode } from 'react';
import { isPlaceholderThumbnail } from '@/lib/thumbnail-placeholder';
import { hasStoredLibraryThumbnail, type LibraryImageMedia } from '@/lib/library-image';

/** Display only. Selection and generation retain the caller's original asset. */
export function LibraryImageThumbnail({ asset, alt = '', className, posterOnly = false, originalOnly = false, fallback = null }: {
  asset: LibraryImageMedia;
  alt?: string;
  className?: string;
  posterOnly?: boolean;
  originalOnly?: boolean;
  fallback?: ReactNode;
}) {
  const protectedPoster = isEditorialOwnedMediaUrl(asset.thumbUrl) && !asset.thumbnailAccessUrl;
  const { access, refresh, retired } = useLibraryDisplayAccess(asset, protectedPoster);
  const [failedThumbnail, setFailedThumbnail] = useState<string | null>(null);
  const [failedOriginal, setFailedOriginal] = useState<string | null>(null);
  const candidate = mediaDisplayUrl(asset.thumbUrl, access.thumbnailAccessUrl);
  const hasPoster = asset.thumbUrl ? hasStoredLibraryThumbnail(asset) : !posterOnly && Boolean(access.thumbnailAccessUrl);
  const thumbnail = !originalOnly && hasPoster && !isPlaceholderThumbnail(candidate) ? candidate : null;
  const availableThumbnail = thumbnail !== failedThumbnail ? thumbnail : null;
  const original = posterOnly || asset.kind === 'video' || asset.kind === 'audio'
    ? null : mediaDisplayUrl(asset.url, access.accessUrl);
  const displaySrc = availableThumbnail ?? (original !== failedOriginal ? original : null);
  if (retired) return null;
  if (!displaySrc) return fallback;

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
      onError={() => {
        const failed = displaySrc === thumbnail ? setFailedThumbnail : setFailedOriginal;
        // A renewed grant or repaired thumbnail gets a new source and remains eligible.
        if (asset.readAccessRef) void refresh().then(() => failed(displaySrc));
        else failed(displaySrc);
      }}
    />
  );
}
