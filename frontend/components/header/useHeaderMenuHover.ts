'use client';

import { useCallback, useEffect, useRef, type PointerEvent } from 'react';

/** A closing dialog can uncover a header control under the cursor. Wait
 * for real mouse movement and a short pause before showing its menu. */
export function useHeaderMenuHover(open: boolean, show: () => void) {
  const timer = useRef<number | null>(null);

  const cancel = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  }, []);

  useEffect(() => {
    if (open) cancel();
    return cancel;
  }, [cancel, open]);

  function move(event: PointerEvent<HTMLElement>) {
    if (open || timer.current !== null || event.pointerType !== 'mouse' || event.buttons) return;
    timer.current = window.setTimeout(() => {
      timer.current = null;
      show();
    }, 160);
  }

  return { move, cancel };
}
