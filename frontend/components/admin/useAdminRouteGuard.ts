'use client';

import { useCallback, useEffect, useRef } from 'react';

/** A late history.replaceState can cancel a Next navigation before the new
 * pathname commits. Invalidate deferred URL changes as soon as the user leaves. */
export function useAdminRouteGuard() {
  const revision = useRef(0);

  useEffect(() => {
    const invalidate = () => { revision.current++; };
    const clicked = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]');
      if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
      if (link.origin === location.origin && (link.pathname !== location.pathname || link.search !== location.search)) invalidate();
    };
    document.addEventListener('click', clicked, true);
    window.addEventListener('popstate', invalidate);
    window.addEventListener('pagehide', invalidate);
    return () => {
      invalidate();
      document.removeEventListener('click', clicked, true);
      window.removeEventListener('popstate', invalidate);
      window.removeEventListener('pagehide', invalidate);
    };
  }, []);

  return useCallback(() => {
    const start = revision.current;
    const path = location.pathname;
    return () => revision.current === start && location.pathname === path;
  }, []);
}
