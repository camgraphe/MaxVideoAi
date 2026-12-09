'use client';

import { useEffect, useRef, useState } from 'react';
import { usePublicVideoPlayback } from '@/components/media/usePublicVideoPlayback';
import { isCrawlerUserAgent } from '@/lib/crawler-user-agent';
import { useWideHoverPreview, type HoverPreview } from './useWideHoverPreview';

/** Incidental card previews never transfer video before visible playback intent. */
export function useExampleCardPlayback(src: string | null, requested: boolean, exclusive: boolean, hover?: HoverPreview) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [allowed, setAllowed] = useState(false);
  const [readyAttempt, setReadyAttempt] = useState<number | null>(null);
  const [failedHover, setFailedHover] = useState<string | null>(null);
  const [lockedSource, setLockedSource] = useState<string | null>(null);
  const { attempt, terminalError, begin, fail, setContext, measureNode, measurePlaying,
    measureWaiting, measurePause, restartMeasurement } = usePublicVideoPlayback('examples-card');
  const wideSrc = hover?.src ?? null;
  const available = Boolean(src || wideSrc);
  const shouldPlay = requested && allowed;
  // A continuous preview keeps its source and video element while the pointer moves.
  const selectedSource = lockedSource === src || lockedSource === wideSrc ? lockedSource : null;
  const hoverSrc = shouldPlay && !selectedSource && hover?.interested && wideSrc !== failedHover ? wideSrc : null;
  const phase = useWideHoverPreview(hover?.targetRef, hoverSrc);
  const source = selectedSource ?? (phase === 'wide' ? hoverSrc : phase === 'pending' ? null : src);
  const playbackAttempt = shouldPlay && !terminalError && attempt?.rendition.originalSrc === source ? attempt : null;
  const usingWidePreview = source !== null && source === wideSrc && source !== src;

  useEffect(() => {
    if (!requested || !available) { setAllowed(false); return; }
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const connection = (navigator as Navigator & { connection?: EventTarget & { saveData?: boolean } }).connection;
    const sync = () => setAllowed(document.visibilityState !== 'hidden' && !motion?.matches
      && !connection?.saveData && !isCrawlerUserAgent(navigator.userAgent));
    sync();
    document.addEventListener('visibilitychange', sync);
    motion?.addEventListener?.('change', sync);
    connection?.addEventListener?.('change', sync);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      motion?.removeEventListener?.('change', sync);
      connection?.removeEventListener?.('change', sync);
    };
  }, [available, requested]);

  useEffect(() => {
    if (!shouldPlay) {
      setLockedSource(null);
    } else if (source && !selectedSource) {
      setLockedSource(source);
      begin(source, 'automatic');
    }
  }, [begin, selectedSource, shouldPlay, source]);

  useEffect(() => {
    const node = videoRef.current;
    setReadyAttempt(null);
    if (!node || !playbackAttempt) return;
    let active = true;
    node.muted = true;
    if (exclusive) document.querySelectorAll<HTMLVideoElement>('video[data-examples-card]').forEach((other) => {
      if (other !== node) other.pause();
    });
    setContext({ intended: true, visible: true });
    measureNode(node);
    if (!playbackAttempt.usedOriginalFallback) restartMeasurement('automatic');
    const rejected = () => {
      if (!active) return;
      setReadyAttempt(null);
      if (usingWidePreview) {
        setFailedHover(playbackAttempt.rendition.originalSrc);
        setLockedSource(null);
      }
      setContext({ intended: false });
      measurePause();
    };
    try { void node.play()?.catch(rejected); } catch { rejected(); }
    return () => {
      active = false;
      setContext({ intended: false, visible: false });
      measurePause();
      node.pause();
    };
  }, [exclusive, measureNode, measurePause, playbackAttempt, restartMeasurement, setContext, usingWidePreview]);

  const events = {
    onPlaying: (event: React.SyntheticEvent<HTMLVideoElement>) => {
      if (videoRef.current !== event.currentTarget || !playbackAttempt) return;
      setReadyAttempt(playbackAttempt.id);
      measurePlaying(event.currentTarget);
    },
    onWaiting: (event: React.SyntheticEvent<HTMLVideoElement>) => {
      if (videoRef.current !== event.currentTarget || !playbackAttempt) return;
      setReadyAttempt(null);
      measureWaiting();
    },
    onPause: (event: React.SyntheticEvent<HTMLVideoElement>) => {
      if (videoRef.current !== event.currentTarget || !playbackAttempt) return;
      setReadyAttempt(null);
      setContext({ intended: false });
      measurePause();
    },
    onError: (event: React.SyntheticEvent<HTMLVideoElement>) => {
      if (videoRef.current !== event.currentTarget || !playbackAttempt) return;
      setReadyAttempt(null);
      if (usingWidePreview) {
        setFailedHover(playbackAttempt.rendition.originalSrc);
        setLockedSource(null);
      }
      fail(playbackAttempt.id, event.currentTarget.error?.code);
    },
  };
  return { videoRef, playbackAttempt, events, videoReady: playbackAttempt !== null && playbackAttempt.id === readyAttempt };
}
