'use client';

import { normalizeGenerationObservation } from '@/lib/generation-observation';
import { useLibraryDisplayAccess } from '@/hooks/useLibraryMediaAccess';
import { mediaDisplayUrl } from '@/lib/media-read-access';
import { isPlaceholderMediaUrl, isSignedMediaUrl } from '@/lib/media';
import { useState } from 'react';

import { AppDemoVideo } from '@/components/media/AppDemoVideo.client';
import clsx from 'clsx';
import Image from 'next/image';
import type { VideoItem } from '@/types/video-groups';
import { ProcessingOverlay } from '@/components/groups/ProcessingOverlay';
import {
  getInlinePreviewUrl,
  isVideo,
  resolvePreviewItemHasAudio,
  resolvePreviewItemStatus,
} from './composite-preview-dock-utils';

interface CompositePreviewDockTileProps {
  activeVideoKey: string | null;
  index: number;
  isLooping: boolean;
  isMuted: boolean;
  isPlaying: boolean;
  isSingleLayout: boolean;
  isVideoReady: boolean;
  item: VideoItem;
  itemKey: string;
  markReady: (itemKey: string) => void;
  onVideoCanPlay: (itemKey: string, video: HTMLVideoElement) => void;
  onVideoLoadedData: (itemKey: string, video: HTMLVideoElement) => void;
  registerVideo: (itemKey: string) => (element: HTMLVideoElement | null) => void;
  showGroupError: boolean;
  tileCount: number;
  unavailableLabel?: string;
}

export function CompositePreviewDockTile({
  activeVideoKey,
  index,
  isLooping,
  isMuted,
  isPlaying,
  isSingleLayout,
  isVideoReady,
  item,
  itemKey,
  markReady,
  onVideoCanPlay,
  onVideoLoadedData,
  registerVideo,
  showGroupError,
  tileCount,
  unavailableLabel = 'Preview unavailable',
}: CompositePreviewDockTileProps) {
  const { access, refresh, retired } = useLibraryDisplayAccess(item.mediaReadAccess ?? {});
  const thumb = retired ? undefined : mediaDisplayUrl(item.thumb, access.thumbnailAccessUrl);
  const [failedThumbUrl, setFailedThumbUrl] = useState<string | null>(null);
  const [failedVideoUrl, setFailedVideoUrl] = useState<string | null>(null);
  const video = isVideo(item);
  const mediaFitClass = 'object-contain';
  const itemStatus = resolvePreviewItemStatus(item);
  const shouldPlayVideo = isPlaying && itemKey === activeVideoKey;
  const curated = item.meta?.curated === true;
  const showReadyThumb = Boolean(
    thumb && (curated || (!isPlaceholderMediaUrl(thumb) && failedThumbUrl !== thumb))
  );
  // A selected personal result still needs a first frame when no poster exists.
  // Curated demos retain their intent-only reader, and other gallery cards stay idle.
  const shouldLoadVideo = shouldPlayVideo || (!curated && !showReadyThumb);
  const inlinePreviewUrl = shouldLoadVideo && !retired
    ? mediaDisplayUrl(getInlinePreviewUrl(item), access.playbackAccessUrl ?? access.accessUrl)
    : undefined;
  const hasVideoError = Boolean(inlinePreviewUrl && failedVideoUrl === inlinePreviewUrl);
  const itemMessage = typeof item.meta?.message === 'string' ? (item.meta.message as string) : undefined;
  const hasAudio = resolvePreviewItemHasAudio(item);

  return (
    <figure
      className={clsx(
        'group relative flex items-center justify-center overflow-hidden bg-[var(--surface-2)]',
        isSingleLayout ? 'rounded-none' : 'rounded-card'
      )}
    >
      <div className="absolute inset-0">
        {itemStatus === 'completed' && video ? (
          <>
            {showReadyThumb && thumb ? (
              <Image
                src={thumb}
                unoptimized={isSignedMediaUrl(thumb)}
                referrerPolicy="no-referrer"
                alt=""
                fill
                priority={itemKey === activeVideoKey}
                fetchPriority={itemKey === activeVideoKey ? 'high' : undefined}
                sizes="(max-width: 1024px) 100vw, calc(100vw - 420px)"
                className={clsx(
                  'pointer-events-none z-10 transition-opacity duration-150',
                  mediaFitClass,
                  shouldPlayVideo && isVideoReady && !hasVideoError ? 'opacity-0' : 'opacity-100'
                )}
                onError={() => { void refresh().then(recovered => { if (!recovered) setFailedThumbUrl(thumb); }); }}
              />
            ) : null}
            {shouldPlayVideo && inlinePreviewUrl && item.meta?.curated === true ? (
              <AppDemoVideo src={inlinePreviewUrl} muted={isMuted} loop={isLooping}
                className={clsx('relative z-0 h-full w-full', mediaFitClass)} register={registerVideo(itemKey)}
                onLoadedData={video => onVideoLoadedData(itemKey, video)} onCanPlay={video => onVideoCanPlay(itemKey, video)} />
            ) : inlinePreviewUrl ? (
              <video
                ref={registerVideo(itemKey)}
                data-preview-video="active"
                src={inlinePreviewUrl}
                className={clsx('relative z-0 h-full w-full', mediaFitClass)}
                muted={isMuted}
                playsInline
                autoPlay={shouldPlayVideo}
                preload="auto"
                loop={isLooping}
                onLoadedData={(event) => {
                  setFailedVideoUrl(null);
                  onVideoLoadedData(itemKey, event.currentTarget);
                }}
                onCanPlay={(event) => {
                  setFailedVideoUrl(null);
                  onVideoCanPlay(itemKey, event.currentTarget);
                }}
                onError={() => { void refresh().then(recovered => { if (!recovered) setFailedVideoUrl(inlinePreviewUrl); }); }}
              />
            ) : null}
            {hasVideoError ? (
              <div role="status" className="absolute inset-0 z-20 flex items-center justify-center bg-surface-glass-80 px-4 text-center text-sm text-text-secondary">
                {unavailableLabel}
              </div>
            ) : null}
          </>
        ) : thumb ? (
          <Image
            src={thumb}
            unoptimized={isSignedMediaUrl(thumb)}
            referrerPolicy="no-referrer"
            alt=""
            fill
            priority={itemKey === activeVideoKey}
            fetchPriority={itemKey === activeVideoKey ? 'high' : undefined}
            sizes="(max-width: 1024px) 100vw, calc(100vw - 420px)"
            className={clsx('pointer-events-none', mediaFitClass)}
            onLoadingComplete={() => markReady(itemKey)}
            onError={() => { void refresh(); }}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-surface-2 via-surface to-surface-2 text-[11px] uppercase tracking-micro text-text-muted">
            Media
          </div>
        )}
      </div>
      {hasAudio && itemStatus === 'completed' && video ? (
        <span className="sr-only">Audio available</span>
      ) : null}
      <div className="pointer-events-none block" style={{ width: '100%', aspectRatio: '16 / 9' }} aria-hidden />
      <div
        className={clsx(
          'pointer-events-none absolute inset-0 border transition',
          isSingleLayout
            ? 'border-transparent rounded-none'
            : 'border-preview-outline-idle rounded-card group-hover:border-preview-outline-hover'
        )}
      />
      {itemStatus !== 'completed' && !showGroupError ? (
        <ProcessingOverlay
          className="absolute inset-0"
          state={itemStatus === 'error' ? 'error' : 'pending'}
          message={itemMessage}
          engineId={item.engineId}
          observation={normalizeGenerationObservation(item.meta?.observation)}
          startedAt={typeof item.meta?.startedAt === 'number' ? item.meta.startedAt : undefined}
          etaSeconds={typeof item.meta?.etaSeconds === 'number' ? item.meta.etaSeconds : undefined}
          etaSource={item.meta?.etaSource === 'observed' ? 'observed' : 'heuristic'}
          tone="light"
          tileIndex={index + 1}
          tileCount={tileCount}
        />
      ) : null}
    </figure>
  );
}
