'use client';

import { useCallback, useEffect, useRef, useState, type SyntheticEvent } from 'react';

import { usePublicVideoPlayback } from '@/components/media/usePublicVideoPlayback';

type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

type PlaybackItem = {
  id: string;
  videoSrc?: string | null;
};

export function useHeroVideoPlayback<T extends PlaybackItem>(
  items: T[],
  { mobileAutoplay = false }: { mobileAutoplay?: boolean } = {},
) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [status, setStatus] = useState<PlaybackStatus>('idle');
  const [hasUserPaused, setHasUserPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [progress, setProgress] = useState(0);
  const [shouldLoadVideo, setShouldLoadVideo] = useState(false);
  const [autoplay, setAutoplay] = useState<'manual' | 'idle' | 'visible'>('manual');
  const [isPlayerVisible, setIsPlayerVisible] = useState(false);
  const [isDocumentVisible, setIsDocumentVisible] = useState(true);
  const [isFrameReady, setIsFrameReady] = useState(false);
  const [manualPlayRequest, setManualPlayRequest] = useState(0);
  const playerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const transitionCanvasRef = useRef<HTMLCanvasElement>(null);
  const [hasTransitionFrame, setHasTransitionFrame] = useState(false);
  const idleHandleRef = useRef<number | null>(null);
  const idleUsesRequestRef = useRef(false);
  const generationRef = useRef(0);
  const playAttemptRef = useRef(0);
  const userPausedRef = useRef(false);
  const pendingManualPlayRef = useRef(false);
  const needsGestureRef = useRef(false);
  const playerVisibleRef = useRef(false);
  const documentVisibleRef = useRef(true);
  const lastEndedVideoRef = useRef<HTMLVideoElement | null>(null);
  const selected = items[selectedIndex] ?? items[0];
  const {
    attempt, begin, fail, setContext, restartMeasurement,
    measureNode, measurePlaying, measureWaiting, measurePause,
  } = usePublicVideoPlayback('home');
  const playbackAttempt = attempt?.rendition.originalSrc === selected?.videoSrc
    ? attempt
    : null;

  const cancelScheduledLoad = useCallback(() => {
    const handle = idleHandleRef.current;
    if (handle === null) return;
    if (idleUsesRequestRef.current && typeof window.cancelIdleCallback === 'function') {
      window.cancelIdleCallback(handle);
    } else {
      window.clearTimeout(handle);
    }
    idleHandleRef.current = null;
  }, []);

  const playCurrent = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    setContext({ intended: true });
    measureNode(video);
    const generation = generationRef.current;
    const playAttempt = ++playAttemptRef.current;
    setStatus('loading');
    void video.play().catch((error: unknown) => {
      if (
        generationRef.current === generation &&
        playAttemptRef.current === playAttempt &&
        videoRef.current === video &&
        !(error instanceof DOMException && error.name === 'AbortError')
      ) {
        setHasTransitionFrame(false);
        setIsFrameReady(false);
        if (mobileAutoplay && error instanceof DOMException && error.name === 'NotAllowedError') {
          // A playback policy rejection can be cleared by a tap on the same video.
          needsGestureRef.current = true;
          setContext({ intended: false });
          setStatus('paused');
          return;
        }
        setStatus('error');
      }
    });
  }, [measureNode, mobileAutoplay, setContext]);

  const pauseForEnvironment = useCallback(() => {
    playAttemptRef.current += 1;
    measurePause();
    videoRef.current?.pause();
  }, [measurePause]);

  useEffect(() => {
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const desktopQuery = window.matchMedia('(min-width: 768px)');
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const updatePolicy = () => {
      if (motionQuery.matches || connection?.saveData) setAutoplay('manual');
      else if (desktopQuery.matches) setAutoplay('idle');
      else setAutoplay(mobileAutoplay ? 'visible' : 'manual');
    };
    updatePolicy();
    desktopQuery.addEventListener('change', updatePolicy);
    motionQuery.addEventListener('change', updatePolicy);
    return () => {
      desktopQuery.removeEventListener('change', updatePolicy);
      motionQuery.removeEventListener('change', updatePolicy);
    };
  }, [mobileAutoplay]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    const observer = new IntersectionObserver(([entry]) => {
      const visible = Boolean(entry?.isIntersecting);
      playerVisibleRef.current = visible;
      setIsPlayerVisible(visible);
      setContext({ visible: visible && documentVisibleRef.current });
      if (!visible) pauseForEnvironment();
    }, { threshold: 0.01 });
    observer.observe(player);
    return () => observer.disconnect();
  }, [pauseForEnvironment, setContext]);

  useEffect(() => {
    const updateVisibility = () => {
      const visible = document.visibilityState !== 'hidden';
      documentVisibleRef.current = visible;
      setIsDocumentVisible(visible);
      setContext({ visible: visible && playerVisibleRef.current });
      if (!visible) pauseForEnvironment();
    };
    updateVisibility();
    document.addEventListener('visibilitychange', updateVisibility);
    return () => document.removeEventListener('visibilitychange', updateVisibility);
  }, [pauseForEnvironment, setContext]);

  useEffect(() => {
    cancelScheduledLoad();
    if (shouldLoadVideo || !selected?.videoSrc || autoplay === 'manual' || !isPlayerVisible || !isDocumentVisible) return;
    const generation = generationRef.current;
    const loadPreview = () => {
      idleHandleRef.current = null;
      if (generationRef.current !== generation || !playerVisibleRef.current || !documentVisibleRef.current) return;
      if (autoplay === 'visible') {
        // A scroll can precede window.load in the same frame as the observer's next update.
        const rect = playerRef.current?.getBoundingClientRect();
        if (!rect || rect.bottom <= 0 || rect.top >= window.innerHeight || rect.right <= 0 || rect.left >= window.innerWidth) return;
      }
      begin(selected.videoSrc!, 'automatic');
      setContext({ intended: true });
      setShouldLoadVideo(true);
      setStatus('loading');
    };
    if (autoplay === 'visible') {
      // Defer even the MP4 request until the page and the responsive poster have settled.
      const poster = playerRef.current?.querySelector<HTMLImageElement>('picture img');
      const onPageLoad = () => {
        if (!poster || poster.complete) return loadPreview();
        poster.addEventListener('load', loadPreview);
        poster.addEventListener('error', loadPreview);
      };
      if (document.readyState === 'complete') onPageLoad();
      else window.addEventListener('load', onPageLoad, { once: true });
      return () => {
        window.removeEventListener('load', onPageLoad);
        poster?.removeEventListener('load', loadPreview);
        poster?.removeEventListener('error', loadPreview);
      };
    }
    if (typeof window.requestIdleCallback === 'function') {
      idleUsesRequestRef.current = true;
      idleHandleRef.current = window.requestIdleCallback(loadPreview, { timeout: 1800 });
    } else {
      idleUsesRequestRef.current = false;
      idleHandleRef.current = window.setTimeout(loadPreview, 1200);
    }
    return cancelScheduledLoad;
  }, [autoplay, begin, cancelScheduledLoad, isDocumentVisible, isPlayerVisible, selected?.id, selected?.videoSrc, setContext, shouldLoadVideo]);

  useEffect(() => {
    if (!shouldLoadVideo || !selected?.videoSrc) return;
    if (!isDocumentVisible || document.visibilityState === 'hidden') return;
    if (pendingManualPlayRef.current) {
      pendingManualPlayRef.current = false;
      playCurrent();
      return;
    }
    if (!isPlayerVisible || userPausedRef.current || needsGestureRef.current) return;
    playCurrent();
  }, [isDocumentVisible, isPlayerVisible, manualPlayRequest, playbackAttempt?.id, playCurrent, selected?.id, selected?.videoSrc, shouldLoadVideo]);

  useEffect(() => () => {
    generationRef.current += 1;
    playAttemptRef.current += 1;
    cancelScheduledLoad();
    videoRef.current?.pause();
  }, [cancelScheduledLoad]);

  function resetForSelection(videoSrc: string, trigger: 'user' | 'automatic' = 'user') {
    if (trigger === 'user') setHasTransitionFrame(false);
    generationRef.current += 1;
    playAttemptRef.current += 1;
    cancelScheduledLoad();
    videoRef.current?.pause();
    userPausedRef.current = false;
    needsGestureRef.current = false;
    pendingManualPlayRef.current = trigger === 'user';
    begin(videoSrc, trigger, { force: true });
    setContext({ intended: true });
    setHasUserPaused(false);
    if (trigger === 'user') setIsMuted(true);
    setStatus('loading');
    setProgress(0);
    setCurrentTime(0);
    setIsFrameReady(false);
    setShouldLoadVideo(true);
    setManualPlayRequest((value) => value + 1);
  }

  function selectAndPlay(index: number) {
    const next = items[index] ?? items[0];
    if (!next?.videoSrc) return;
    resetForSelection(next.videoSrc);
    setSelectedIndex(index);
  }

  function handlePlayToggle() {
    if (!selected?.videoSrc) return;
    if (!shouldLoadVideo) {
      resetForSelection(selected.videoSrc);
      return;
    }
    if (status === 'playing') {
      playAttemptRef.current += 1;
      userPausedRef.current = true;
      setContext({ intended: false });
      measurePause();
      setHasUserPaused(true);
      setStatus('paused');
      videoRef.current?.pause();
      return;
    }
    userPausedRef.current = false;
    setContext({ intended: true });
    setHasUserPaused(false);
    if (needsGestureRef.current && status !== 'error' && document.visibilityState !== 'hidden') {
      needsGestureRef.current = false;
      restartMeasurement('user');
      playCurrent();
      return;
    }
    pendingManualPlayRef.current = true;
    if (status === 'error') {
      needsGestureRef.current = false;
      begin(selected.videoSrc, 'user', { force: true });
      setIsFrameReady(false);
      setStatus('loading');
    }
    setManualPlayRequest((value) => value + 1);
  }

  function isCurrentVideo(event: SyntheticEvent<HTMLVideoElement>) {
    return videoRef.current === event.currentTarget;
  }

  function handlePlaybackError(video: HTMLVideoElement, attemptId: number) {
    if (videoRef.current !== video) return;
    playAttemptRef.current += 1;
    setIsFrameReady(false);
    const failure = fail(attemptId, video.error?.code);
    if (failure === 'fallback') setStatus('loading');
    if (failure === 'terminal') { setStatus('error'); setHasTransitionFrame(false); }
  }

  return {
    transitionCanvasRef,
    hasTransitionFrame,
    selectedIndex,
    selected,
    status,
    isPlaying: status === 'playing',
    hasUserPaused,
    isMuted,
    currentTime,
    progress,
    shouldLoadVideo,
    playbackAttempt,
    canAutoplay: autoplay !== 'manual',
    isFrameReady,
    playerRef,
    videoRef,
    selectAndPlay,
    handlePlayToggle,
    handleMuteToggle: () => setIsMuted((value) => !value),
    mediaHandlers: {
      onLoadedData(event: SyntheticEvent<HTMLVideoElement>) {
        if (!isCurrentVideo(event)) return;
        if (autoplay !== 'visible' && !hasTransitionFrame && !needsGestureRef.current) setIsFrameReady(true);
      },
      onPlaying(event: SyntheticEvent<HTMLVideoElement>) {
        if (!isCurrentVideo(event)) return;
        const video = event.currentTarget;
        const generation = generationRef.current;
        measurePlaying(video);
        const reveal = () => {
          if (videoRef.current !== video || generationRef.current !== generation) return;
          setIsFrameReady(true);
          setHasTransitionFrame(false);
        };
        if (hasTransitionFrame && typeof video.requestVideoFrameCallback === 'function') {
          video.requestVideoFrameCallback(reveal);
        } else reveal();
        setStatus('playing');
      },
      onWaiting(event: SyntheticEvent<HTMLVideoElement>) {
        if (!isCurrentVideo(event)) return;
        measureWaiting();
        setStatus('loading');
      },
      onPause(event: SyntheticEvent<HTMLVideoElement>) {
        if (!isCurrentVideo(event)) return;
        measurePause();
        setStatus(userPausedRef.current ? 'paused' : 'loading');
      },
      onEnded(event: SyntheticEvent<HTMLVideoElement>) {
        if (
          !isCurrentVideo(event) ||
          lastEndedVideoRef.current === event.currentTarget ||
          userPausedRef.current ||
          !playerVisibleRef.current ||
          !documentVisibleRef.current ||
          document.visibilityState === 'hidden'
        ) return;
        // Advance only at the natural end; no timer or speculative media loading.
        lastEndedVideoRef.current = event.currentTarget;
        for (let offset = 1; offset <= items.length; offset += 1) {
          const nextIndex = (selectedIndex + offset) % items.length;
          const next = items[nextIndex];
          if (!next?.videoSrc) continue;
          // Keep one decoded frame locally while the next selected video starts.
          // Drawing a cross-origin video is allowed; never export/read canvas pixels.
          const video = event.currentTarget;
          const canvas = transitionCanvasRef.current;
          if (canvas && video.videoWidth > 0 && video.videoHeight > 0 && video.readyState >= 2) {
            try {
              const scale = Math.min(1, 1280 / video.videoWidth);
              canvas.width = Math.round(video.videoWidth * scale);
              canvas.height = Math.round(video.videoHeight * scale);
              const context = canvas.getContext('2d');
              if (context) {
                context.drawImage(video, 0, 0, canvas.width, canvas.height);
                setHasTransitionFrame(true);
              }
            } catch { setHasTransitionFrame(false); }
          }
          resetForSelection(next.videoSrc, 'automatic');
          setSelectedIndex(nextIndex);
          break;
        }
      },
      onError(event: SyntheticEvent<HTMLVideoElement>) {
        if (!playbackAttempt) return;
        handlePlaybackError(event.currentTarget, playbackAttempt.id);
      },
      onTimeUpdate(event: SyntheticEvent<HTMLVideoElement>) {
        if (!isCurrentVideo(event)) return;
        const video = event.currentTarget;
        setCurrentTime(video.currentTime);
        if (video.duration && Number.isFinite(video.duration)) {
          setProgress(Math.min(100, (video.currentTime / video.duration) * 100));
        }
      },
    },
    onSourceError(event: SyntheticEvent<HTMLSourceElement>) {
      const video = event.currentTarget.parentElement as HTMLVideoElement | null;
      if (!video || !playbackAttempt) return;
      handlePlaybackError(video, playbackAttempt.id);
    },
  };
}
