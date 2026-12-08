'use client';
import type { ComponentProps } from 'react';
import { mediaDisplayUrl } from '@/lib/media-read-access';
import { useLibraryDisplayAccess } from '@/hooks/useLibraryMediaAccess';
import type { AssetBrowserAsset } from './AssetLibraryBrowser';
/** Caller retains mount/intent ownership; this adapter only renews the exact read. */
export function LibraryInlineVideo({ asset, ...props }: { asset: AssetBrowserAsset } & Omit<ComponentProps<'video'>, 'src' | 'poster' | 'onError'>) {
  const { access, refresh, retired } = useLibraryDisplayAccess(asset);
  const source = mediaDisplayUrl(asset.previewUrl, access.previewAccessUrl);
  if (retired || !source) return null;
  return <video {...props} src={source} poster={mediaDisplayUrl(asset.thumbUrl, access.thumbnailAccessUrl)} onError={() => { void refresh(); }} />;
}
export function LibraryInlineAudio({ asset, ...props }: { asset: AssetBrowserAsset } & Omit<ComponentProps<'audio'>, 'src' | 'onError'>) {
  const { access, refresh, retired } = useLibraryDisplayAccess(asset);
  if (retired) return null;
  return <audio {...props} src={access.accessUrl ?? asset.url} onError={() => { void refresh(); }} />;
}
