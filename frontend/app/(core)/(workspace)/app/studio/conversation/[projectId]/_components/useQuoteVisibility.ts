import { useEffect, useRef } from 'react';
import { clearStudioPriceSeen, reportFirstStudioPrice } from '@/lib/analytics-client';
import { ANALYTICS_CONSENT_STORAGE_KEY, analyticsConsentFromUpdateEvent, hasAnalyticsConsentInBrowser } from '@/lib/analytics/consent-client';
import {
  COMMERCIAL_ANALYTICS_CONTEXT_CHANGED_EVENT, COMMERCIAL_ANALYTICS_RESOLVED_EVENT,
  isBrowserCommercialAnalyticsExcluded, isBrowserCommercialAnalyticsPending,
} from '@/lib/analytics/commercial-client';

export function useQuoteVisibility(prepared: boolean, expiresAt?: string) {
  const price = useRef<HTMLElement>(null);
  useEffect(() => {
    const node = price.current;
    const expiry = Date.parse(expiresAt ?? '');
    if (!node || !prepared || !(expiry > Date.now()) || typeof window.IntersectionObserver !== 'function') return;
    let observer: IntersectionObserver | undefined;
    let allowed = hasAnalyticsConsentInBrowser();
    const eligible = () => allowed && hasAnalyticsConsentInBrowser() && document.visibilityState === 'visible'
      && Date.now() < expiry && !isBrowserCommercialAnalyticsPending() && !isBrowserCommercialAnalyticsExcluded();
    const stop = () => {
      observer?.disconnect();
      observer = undefined;
    };
    const refresh = (event?: Event) => {
      stop();
      if (event?.type === 'consent:updated') allowed = analyticsConsentFromUpdateEvent(event);
      if (event?.type === 'storage') allowed = hasAnalyticsConsentInBrowser();
      if (!allowed || !hasAnalyticsConsentInBrowser()
        || (!isBrowserCommercialAnalyticsPending() && isBrowserCommercialAnalyticsExcluded())) clearStudioPriceSeen();
      if (!eligible()) return;
      // An unsupported browser may ignore trackVisibility. Never count geometry alone.
      const options = { threshold: 1, trackVisibility: true, delay: 150 };
      try {
        const active = new window.IntersectionObserver(entries => {
          const current = entries.at(-1) as (IntersectionObserverEntry & { isVisible?: boolean }) | undefined;
          if (observer !== active || !eligible() || !current || current.target !== node
            || current.isVisible !== true || !current.isIntersecting || current.intersectionRatio !== 1
            || current.boundingClientRect.width <= 0 || current.boundingClientRect.height <= 0) return;
          stop();
          reportFirstStudioPrice();
        }, options);
        observer = active;
        active.observe(node);
      } catch { stop(); }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === ANALYTICS_CONSENT_STORAGE_KEY) refresh(event);
    };
    window.addEventListener(COMMERCIAL_ANALYTICS_CONTEXT_CHANGED_EVENT, stop);
    window.addEventListener(COMMERCIAL_ANALYTICS_RESOLVED_EVENT, refresh);
    window.addEventListener('consent:updated', refresh);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', refresh);
    refresh();
    return () => {
      stop();
      window.removeEventListener(COMMERCIAL_ANALYTICS_CONTEXT_CHANGED_EVENT, stop);
      window.removeEventListener(COMMERCIAL_ANALYTICS_RESOLVED_EVENT, refresh);
      window.removeEventListener('consent:updated', refresh);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [prepared, expiresAt]);
  return price;
}
