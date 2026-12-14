'use client';

import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import type { useHeroVideoPlayback } from '@/components/marketing/home/useHeroVideoPlayback';
import type { Film } from './reel';

type Player = ReturnType<typeof useHeroVideoPlayback<Film>>;
type VideoEvent = SyntheticEvent<HTMLVideoElement>;

// Browsers can round a seek target to whole microseconds.
const seekPrecision = 1e-6;

export function useReelChapters(films: Film[], player: Player) {
  const { videoRef, playbackAttempt, isPlaying, status } = player;
  const pendingSeek = useRef<number | null>(null);
  const [time, setTime] = useState(0);
  const match = films.findIndex(film => time + seekPrecision < film.end);
  const selectedIndex = match < 0 ? films.length - 1 : match;
  const { start, end } = films[selectedIndex];
  const progress = !playbackAttempt ? 1 : Math.max(0, Math.min(1, (time - start) / (end - start)));

  // Only a new automatic pass starts over. Keep the requested position on fallback or retry.
  useEffect(() => {
    if (playbackAttempt?.trigger === 'automatic' && !playbackAttempt.usedOriginalFallback) setTime(0);
  }, [playbackAttempt]);

  useEffect(() => {
    if (!isPlaying) return;
    const video = videoRef.current;
    if (!video || typeof video.requestVideoFrameCallback !== 'function') return;
    // Update React at cuts. Regular timeupdate events drive the progress bar in between.
    let cancelled = false;
    const follow = () => {
      if (cancelled || videoRef.current !== video) return;
      const seconds = video.currentTime;
      const crossedCut = seconds + seekPrecision < start || seconds + seekPrecision >= end;
      if (crossedCut && !video.seeking && pendingSeek.current === null) setTime(seconds);
      frame = video.requestVideoFrameCallback(follow);
    };
    let frame = video.requestVideoFrameCallback(follow);
    return () => {
      cancelled = true;
      video.cancelVideoFrameCallback?.(frame);
    };
  }, [isPlaying, videoRef, playbackAttempt, start, end]);

  function applySeek(video: HTMLVideoElement) {
    if (videoRef.current !== video || !video.readyState || pendingSeek.current === null) return;
    try {
      video.currentTime = pendingSeek.current;
      pendingSeek.current = null;
    } catch { /* Retry at canplay if the browser cannot seek at loadedmetadata. */ }
  }

  function selectAndPlay(index: number) {
    const video = videoRef.current;
    pendingSeek.current = films[index].start;
    setTime(films[index].start);
    if (video && status !== 'error') applySeek(video);
    if (!isPlaying) player.handlePlayToggle();
  }

  function syncTime({ currentTarget: video }: VideoEvent) {
    if (videoRef.current === video && video.readyState && !video.seeking && pendingSeek.current === null) {
      setTime(video.currentTime);
    }
  }

  const mediaHandlers = {
    ...player.mediaHandlers,
    onLoadedMetadata({ currentTarget: video }: VideoEvent) {
      if (video !== videoRef.current) return;
      if (time > 0 && (playbackAttempt?.usedOriginalFallback || playbackAttempt?.trigger === 'user')) {
        pendingSeek.current ??= time;
      }
      applySeek(video);
    },
    onCanPlay: (event: VideoEvent) => applySeek(event.currentTarget),
    onSeeked: syncTime,
    onTimeUpdate(event: VideoEvent) {
      player.mediaHandlers.onTimeUpdate(event);
      syncTime(event);
    },
  };
  return { selectedIndex, progress, selectAndPlay, mediaHandlers };
}
