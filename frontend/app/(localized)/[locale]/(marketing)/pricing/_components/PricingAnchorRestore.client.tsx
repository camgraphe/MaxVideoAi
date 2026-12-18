'use client';

import { useEffect, useRef } from 'react';
import { consumeAnchorHistoryArrival } from '@/lib/anchor-history-arrival';

const CANCEL_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown', 'pagehide'] as const;
const MAX_WAIT_MS = 30_000;
const FIXED_ANCHORS = new Set(['video-pricing', 'image-pricing', 'audio-pricing', 'tool-pricing', 'full-video-pricing-table', 'pricing-faq']);
type AnchorIntent = { href: string; fromHref: string; id: string; x: number; y: number; explicit: boolean };

/** Restore Pricing destinations missed during streaming, without overriding later navigation intent. */
export function PricingAnchorRestore() {
  const marker = useRef<HTMLSpanElement>(null);
  const historyArrival = useRef<boolean | null>(null);

  useEffect(() => {
    const scope = marker.current?.parentElement;
    if (!scope) return;
    historyArrival.current ??= consumeAnchorHistoryArrival(window);
    const route = new URL(window.location.href);
    let pending: AnchorIntent | null = null;
    let frame: number | null = null;
    let deadline: number | null = null;
    const observer = new window.MutationObserver(restore);
    const anchorId = (url: URL) => {
      try { const id = decodeURIComponent(url.hash.slice(1)); return FIXED_ANCHORS.has(id) || /^[a-z0-9][a-z0-9-]*-pricing$/.test(id) ? id : null; }
      catch { return null; }
    };
    function cancel() {
      pending = null;
      observer.disconnect();
      if (frame !== null) window.cancelAnimationFrame(frame);
      frame = null;
      if (deadline !== null) window.clearTimeout(deadline);
      deadline = null;
    }
    function ready() {
      return ['[data-pricing-content-ready]', '[data-pricing-quick-start-ready]'].every(selector =>
        Array.from(scope!.querySelectorAll(selector)).some(node => !node.parentElement?.closest('[hidden]')));
    }
    function targetFor(id: string) {
      // getElementById may find the pending duplicate or a hidden React transport segment.
      return Array.from(scope!.querySelectorAll<HTMLElement>('[id]'))
        .find(node => node.id === id && !node.closest('[hidden], [aria-busy="true"]'));
    }
    function restore() {
      const intent = pending;
      if (!intent || frame !== null) return;
      // A reveal mutation can precede delivery of the router's queued scroll event.
      if (intent.explicit && window.location.href === intent.href) {
        intent.x = window.scrollX;
        intent.y = window.scrollY;
      }
      if (window.scrollX !== intent.x || window.scrollY !== intent.y) { cancel(); return; }
      if (window.location.href !== intent.href) {
        // Link may commit pushState after the captured click, without a hashchange event.
        if (!intent.explicit || window.location.href !== intent.fromHref) cancel();
        return;
      }
      if (!ready()) return;
      const target = targetFor(intent.id);
      if (!target) { cancel(); return; }
      frame = window.requestAnimationFrame(() => {
        frame = null;
        if (pending !== intent || window.location.href !== intent.href || window.scrollX !== intent.x || window.scrollY !== intent.y || targetFor(intent.id) !== target || !ready()) { cancel(); return; }
        cancel();
        target.scrollIntoView({ block: 'start', behavior: 'instant' });
      });
    }
    function begin(url: URL, id: string, explicit: boolean) {
      pending = { href: url.href, fromHref: window.location.href, id, x: window.scrollX, y: window.scrollY, explicit };
      deadline = window.setTimeout(cancel, MAX_WAIT_MS);
      observer.observe(scope!, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'aria-busy'] });
      restore();
    }
    function click(event: MouseEvent) {
      cancel();
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof window.Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!link || !scope?.contains(link) || link.hasAttribute('download') || (link.target && link.target.toLowerCase() !== '_self')) return;
      const url = new URL(link.href), current = new URL(window.location.href);
      const id = anchorId(url);
      if (!id || url.origin !== current.origin || url.pathname !== current.pathname || url.search !== current.search || (ready() && targetFor(id))) return;
      begin(url, id, true);
      window.queueMicrotask(restore);
    }
    const navigation = window.performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    function atRouteShell() {
      // A localized Link can scroll to the new route's container before its rows stream in.
      // Measure that container instead of assuming a fixed header height.
      if (window.scrollX !== 0 || window.scrollY <= 0 || !navigation?.name?.startsWith(route.origin + '/')) return false;
      if (new URL(navigation.name).pathname === route.pathname) return false;
      const bounds = scope!.getBoundingClientRect();
      return bounds.height > 0 && Math.abs(bounds.top) < 1;
    }
    function scroll() {
      if (pending && window.location.href === pending.href &&
        (pending.explicit || (pending.x === window.scrollX && pending.y === window.scrollY && atRouteShell()))) {
        // Next may scroll to the route shell when a clicked hash target is still suspended.
        // User gestures already cancel the intent before their scroll events arrive.
        pending.x = window.scrollX;
        pending.y = window.scrollY;
        restore();
      } else cancel();
    }
    function historyChange() {
      cancel();
      const current = new URL(window.location.href);
      if (current.origin === route.origin && current.pathname === route.pathname && current.search === route.search) {
        consumeAnchorHistoryArrival(window);
      }
    }
    function hashChange() {
      if (pending?.explicit && window.location.href === pending.href) restore();
      else cancel();
    }
    for (const event of CANCEL_EVENTS) window.addEventListener(event, cancel, { capture: true, passive: true });
    window.addEventListener('scroll', scroll, { capture: true, passive: true });
    window.addEventListener('click', click, true);
    window.addEventListener('hashchange', hashChange);
    window.addEventListener('popstate', historyChange, { capture: true, passive: true });
    const url = new URL(window.location.href), id = anchorId(url);
    // A history arrival always keeps its position, including the exact start of the route.
    if (!historyArrival.current && id && navigation?.type !== 'back_forward' &&
      ((window.scrollX === 0 && window.scrollY === 0) || atRouteShell())) {
      begin(url, id, false);
    }
    return () => {
      cancel();
      for (const event of CANCEL_EVENTS) window.removeEventListener(event, cancel, true);
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('click', click, true);
      window.removeEventListener('hashchange', hashChange);
      window.removeEventListener('popstate', historyChange, true);
    };
  }, []);

  return <span ref={marker} hidden />;
}
