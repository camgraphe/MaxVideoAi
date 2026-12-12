'use client';

import { useEffect, useRef, type ReactNode } from 'react';

// Measure proximity once per frame. Only the artwork moves, so every link
// keeps its original hit area as neighbouring marks grow and settle.
export function ModelOrbit({ children, label }: { children: ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const orbit = ref.current;
    if (!orbit) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const marks = Array.from(orbit.querySelectorAll<HTMLElement>('.mv-satellite'), link => ({
      link,
      x: parseFloat(link.style.left) / 100,
      y: parseFloat(link.style.top) / 100,
    }));
    let frame = 0;
    let x = 0;
    let y = 0;
    function reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      for (const { link } of marks) {
        link.style.removeProperty('--zoom');
        link.style.removeProperty('--drift');
        link.style.removeProperty('--lift');
      }
    }
    const paint = () => {
      frame = 0;
      const { left, top, width, height } = orbit.getBoundingClientRect();
      const radius = Math.min(width * .33, height * .62);
      if (!radius || x < left || x > left + width || y < top || y > top + height) return reset();
      for (const mark of marks) {
        const dx = mark.x * width + left - x;
        const dy = mark.y * height + top - y;
        const weight = Math.max(0, 1 - (dx * dx + dy * dy) / (radius * radius)) ** 3;
        const link = mark.link;
        link.style.setProperty('--zoom', (1 + weight * .65).toFixed(3));
        link.style.setProperty('--drift', (dx * .22 * weight).toFixed(2) + 'px');
        link.style.setProperty('--lift', ((dy * .24 - 5) * weight).toFixed(2) + 'px');
      }
    };
    function track(event: PointerEvent) {
      if (event.pointerType === 'touch' || reduce.matches) return;
      x = event.clientX;
      y = event.clientY;
      if (!frame) frame = requestAnimationFrame(paint);
    }
    orbit.addEventListener('pointermove', track, { passive: true });
    orbit.addEventListener('pointerleave', reset);
    orbit.addEventListener('pointercancel', reset);
    window.addEventListener('blur', reset);
    reduce.addEventListener('change', reset);
    return () => {
      reset();
      orbit.removeEventListener('pointermove', track);
      orbit.removeEventListener('pointerleave', reset);
      orbit.removeEventListener('pointercancel', reset);
      window.removeEventListener('blur', reset);
      reduce.removeEventListener('change', reset);
    };
  }, [children]);
  return <div ref={ref} className="mv-orbit" role="group" aria-label={label}>{children}</div>;
}
