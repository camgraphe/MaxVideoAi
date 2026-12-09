'use client';

import { useEffect, useState, type RefObject } from 'react';

const MIN_DISPLAY_PIXELS = 320;
const HOVER_DELAY_MS = 140;

export type HoverPreview = {
  targetRef: RefObject<HTMLElement | null>;
  interested: boolean;
  src?: string | null;
};

type Phase = 'base' | 'pending' | 'wide';

/** Observe only the interested card, so a layout change can choose a different clip. */
export function useWideHoverPreview(targetRef: HoverPreview['targetRef'] | undefined, src: string | null): Phase {
  const [selection, setSelection] = useState<{ src: string; phase: Phase } | null>(null);

  useEffect(() => {
    if (!src) {
      setSelection(null);
      return;
    }
    const target = targetRef?.current;
    const pointer = window.matchMedia?.('(hover: hover) and (pointer: fine)');
    if (!target || !pointer) {
      setSelection({ src, phase: 'base' });
      return;
    }

    const cover = target.querySelector('img');
    let eligibility: 'base' | 'cover' | 'dwell' | undefined;
    let timer: number | undefined;
    const sync = () => {
      const { width, height } = target.getBoundingClientRect();
      const density = Math.min(window.devicePixelRatio || 1, 2);
      const wide = pointer.matches && Math.max(width, height) * density >= MIN_DISPLAY_PIXELS;
      const next = !wide ? 'base' : cover?.complete === false ? 'cover' : 'dwell';
      if (next === eligibility) return;
      eligibility = next;
      window.clearTimeout(timer);
      setSelection({ src, phase: next === 'base' ? 'base' : 'pending' });
      if (next === 'dwell') timer = window.setTimeout(() => setSelection({ src, phase: 'wide' }), HOVER_DELAY_MS);
    };

    const observer = typeof window.ResizeObserver === 'function' ? new window.ResizeObserver(sync) : null;
    observer?.observe(target);
    window.addEventListener('resize', sync);
    pointer.addEventListener?.('change', sync);
    cover?.addEventListener('load', sync);
    cover?.addEventListener('error', sync);
    sync();
    return () => {
      window.clearTimeout(timer);
      observer?.disconnect();
      window.removeEventListener('resize', sync);
      pointer.removeEventListener?.('change', sync);
      cover?.removeEventListener('load', sync);
      cover?.removeEventListener('error', sync);
    };
  }, [src, targetRef]);

  if (!src) return 'base';
  return selection?.src === src ? selection.phase : 'pending';
}
