'use client';

import { useCallback, useEffect, useRef } from 'react';

type LaunchState = {
  videoCreate: boolean;
  isButtonAnimating: boolean;
  isLoading: boolean;
  isPricing: boolean;
  pendingCount: number;
  price: number | null;
};

export function useComposerLaunchScroll({
  videoCreate, isButtonAnimating, isLoading, isPricing, pendingCount, price,
}: LaunchState) {
  const generationControlsRef = useRef<HTMLDivElement>(null);
  const launchScroll = useRef<number | null>(null);

  // A taller preview can push the action behind the mobile navigation.
  // Follow only this submission, and give up if the user moved away.
  useEffect(() => {
    if (launchScroll.current === null) return;
    const frame = window.requestAnimationFrame(() => {
      const previous = launchScroll.current;
      launchScroll.current = null;
      const controls = generationControlsRef.current;
      if (!videoCreate || !controls || window.scrollY !== previous || document.activeElement?.matches('input, textarea, [contenteditable="true"]')) return;
      const nav = controls.closest('.app-experience')?.querySelector('.app-navigation-mobile')?.getBoundingClientRect();
      if (!nav?.height) return;
      const overflow = controls.getBoundingClientRect().bottom - nav.top;
      if (overflow > 0) window.scrollBy({ top: Math.ceil(overflow) + 24, behavior: 'instant' });
      if (isButtonAnimating || isLoading || isPricing || pendingCount) launchScroll.current = window.scrollY;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [videoCreate, isButtonAnimating, isLoading, isPricing, pendingCount, price]);

  const rememberLaunchScroll = useCallback(() => {
    launchScroll.current = videoCreate && window.matchMedia?.('(max-width: 767px)').matches ? window.scrollY : null;
  }, [videoCreate]);

  return { generationControlsRef, rememberLaunchScroll };
}
