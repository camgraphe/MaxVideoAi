import { hasAnalyticsConsentInBrowser } from './analytics/consent-client';
import { isBrowserCommercialAnalyticsExcluded, isBrowserCommercialAnalyticsPending } from './analytics/commercial-client';
import { projectAllowedAnalyticsPayload } from './analytics/journey';

export type AnalyticsPayload = Record<string, unknown>;

export type AnalyticsClientEventDetail = {
  event: string;
  payload?: AnalyticsPayload;
};

type StoredAnalyticsEvent = {
  event: string;
  payload?: AnalyticsPayload;
  createdAt: number;
};

export const PENDING_AUTH_EVENT_STORAGE_KEY = 'mvai.pending-auth-event.v1';
export const PENDING_AUTH_EVENT_TTL_MS = 15 * 60 * 1000;
export const PENDING_AUTH_EVENT_UPDATED = 'mvai:pending-auth-analytics';
export const PENDING_TOPUP_CANCELLED_STORAGE_KEY = 'mv-pending-topup-cancelled-event';
const RECENT_ANALYTICS_EVENT_TTL_MS = 1500;

declare global {
  interface Window {
    __mvaiRecentAnalyticsEvents?: Record<string, number>;
    __mvaiGoogleAdsConfiguredIds?: Record<string, boolean>;
    gtag?: (...args: unknown[]) => void;
  }
}

export function dispatchAnalyticsEvent(event: string, payload?: AnalyticsPayload): void {
  if (!hasAnalyticsConsentInBrowser() || isBrowserCommercialAnalyticsExcluded()) {
    clearPendingAnalyticsEvent();
    return;
  }
  try {
    const projectedPayload = projectAllowedAnalyticsPayload(event, payload);
    if (!projectedPayload) return;
    window.dispatchEvent(new CustomEvent<AnalyticsClientEventDetail>('mvai:analytics', {
      detail: { event, payload: projectedPayload },
    }));
  } catch {
    // Ignore analytics transport failures in the UI.
  }
}

// A presence bit for the tab, never a quote, person, journey, price or timestamp.
const STUDIO_PRICE_SEEN = 'mvai.studio-price-seen.v1';

export function clearStudioPriceSeen(): void {
  if (typeof window === 'undefined') return;
  try { window.sessionStorage.removeItem(STUDIO_PRICE_SEEN); } catch { /* Storage unavailable. */ }
}

export function reportFirstStudioPrice(): void {
  if (!hasAnalyticsConsentInBrowser() || isBrowserCommercialAnalyticsPending()
    || isBrowserCommercialAnalyticsExcluded()) return;
  try {
    const storage = window.sessionStorage;
    if (storage.getItem(STUDIO_PRICE_SEEN) !== null) return;
    storage.setItem(STUDIO_PRICE_SEEN, '1');
    if (storage.getItem(STUDIO_PRICE_SEEN) !== '1') return;
  } catch {
    // A reload must never count twice just because storage is blocked.
    return;
  }
  dispatchAnalyticsEvent('studio_quote_visible', { route_family: 'workspace' });
}

export function persistPendingAnalyticsEvent(event: string, payload?: AnalyticsPayload): void {
  if (!hasAnalyticsConsentInBrowser() || isBrowserCommercialAnalyticsExcluded()) {
    clearPendingAnalyticsEvent();
    return;
  }
  try {
    const projectedPayload = projectAllowedAnalyticsPayload(event, payload);
    if (!projectedPayload) {
      clearPendingAnalyticsEvent();
      return;
    }
    const stored: StoredAnalyticsEvent = {
      event,
      payload: projectedPayload,
      createdAt: Date.now(),
    };
    window.sessionStorage.setItem(PENDING_AUTH_EVENT_STORAGE_KEY, JSON.stringify(stored));
    if (typeof window.Event === 'function') window.dispatchEvent(new window.Event(PENDING_AUTH_EVENT_UPDATED));
  } catch {
    // Ignore storage failures.
  }
}

export function readPendingAnalyticsEvent(): StoredAnalyticsEvent | null {
  if (!hasAnalyticsConsentInBrowser() || isBrowserCommercialAnalyticsExcluded()) {
    clearPendingAnalyticsEvent();
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(PENDING_AUTH_EVENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredAnalyticsEvent | null;
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.event !== 'string' || !parsed.event.trim()) return null;
    if (typeof parsed.createdAt !== 'number' || !Number.isFinite(parsed.createdAt)) return null;
    if (Date.now() - parsed.createdAt > PENDING_AUTH_EVENT_TTL_MS) {
      window.sessionStorage.removeItem(PENDING_AUTH_EVENT_STORAGE_KEY);
      return null;
    }
    const payload = projectAllowedAnalyticsPayload(parsed.event, parsed.payload);
    if (!payload) {
      window.sessionStorage.removeItem(PENDING_AUTH_EVENT_STORAGE_KEY);
      return null;
    }
    const sanitized = { event: parsed.event, payload, createdAt: parsed.createdAt };
    window.sessionStorage.setItem(PENDING_AUTH_EVENT_STORAGE_KEY, JSON.stringify(sanitized));
    return sanitized;
  } catch {
    return null;
  }
}

export function clearPendingAnalyticsEvent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PENDING_AUTH_EVENT_STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
}

export function persistPendingTopupCancelledEvent(payload: AnalyticsPayload): void {
  if (!hasAnalyticsConsentInBrowser() || isBrowserCommercialAnalyticsExcluded()) {
    clearPendingTopupCancelledEvent();
    return;
  }
  try {
    const projectedPayload = projectAllowedAnalyticsPayload('topup_cancelled', payload);
    if (!projectedPayload) {
      clearPendingTopupCancelledEvent();
      return;
    }
    window.sessionStorage.setItem(PENDING_TOPUP_CANCELLED_STORAGE_KEY, JSON.stringify(projectedPayload));
  } catch {
    // Ignore storage failures.
  }
}

export function readPendingTopupCancelledEvent(): AnalyticsPayload | null {
  if (!hasAnalyticsConsentInBrowser() || isBrowserCommercialAnalyticsExcluded()) {
    clearPendingTopupCancelledEvent();
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(PENDING_TOPUP_CANCELLED_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      clearPendingTopupCancelledEvent();
      return null;
    }
    const payload = projectAllowedAnalyticsPayload('topup_cancelled', parsed as AnalyticsPayload);
    if (!payload) {
      clearPendingTopupCancelledEvent();
      return null;
    }
    window.sessionStorage.setItem(PENDING_TOPUP_CANCELLED_STORAGE_KEY, JSON.stringify(payload));
    return payload;
  } catch {
    clearPendingTopupCancelledEvent();
    return null;
  }
}

export function clearPendingTopupCancelledEvent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PENDING_TOPUP_CANCELLED_STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
}

export function shouldDispatchRecentAnalyticsEvent(eventKey: string, ttlMs = RECENT_ANALYTICS_EVENT_TTL_MS): boolean {
  if (typeof window === 'undefined') return false;
  if (!eventKey.trim()) return false;

  const registry = (window.__mvaiRecentAnalyticsEvents ??= {});
  const now = Date.now();

  for (const [key, timestamp] of Object.entries(registry)) {
    if (!Number.isFinite(timestamp) || now - timestamp > ttlMs) {
      delete registry[key];
    }
  }

  const lastSentAt = registry[eventKey];
  if (typeof lastSentAt === 'number' && now - lastSentAt < ttlMs) {
    return false;
  }

  registry[eventKey] = now;
  return true;
}

export function suppressLoadedAnalyticsForExcludedRoute({
  gaId,
}: {
  gaId?: string;
} = {}): void {
  if (typeof window === 'undefined') return;

  const helpers = window as typeof window & Record<string, unknown>;

  if (gaId) {
    helpers[`ga-disable-${gaId}`] = true;
  }

  try {
    delete helpers.__mvaiGoogleAdsConfiguredIds;
  } catch {
    helpers.__mvaiGoogleAdsConfiguredIds = undefined;
  }

  try {
    delete helpers.gtag;
  } catch {
    helpers.gtag = undefined;
  }

  const loadedScripts = document.querySelectorAll<HTMLScriptElement>(
    [
      'script#ga-init',
      'script#gcm-default',
      'script[src*="googletagmanager.com/gtag/js"]',
      'script[src*="googletagmanager.com/gtm.js"]',
      'script[src*="googlesyndication.com"]',
    ].join(',')
  );

  loadedScripts.forEach((script) => {
    script.parentNode?.removeChild(script);
  });
}
