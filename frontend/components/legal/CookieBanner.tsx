'use client';

import '@/styles/cookie-consent.css';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import clsx from 'clsx';
import { Cookie } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { createDefaultConsent, mergeConsent, parseConsent, type ConsentCategory, type ConsentRecord } from '@/lib/consent';
import { Button } from '@/components/ui/Button';
import { CookiePreferencesPanel } from '@/components/legal/CookiePreferencesPanel';
import { COOKIE_BANNER_COPY, HOME_COOKIE_BANNER_COPY, resolveCookieBannerLocale } from '@/components/legal/cookie-banner-copy';
import { FALLBACK_COOKIE_POLICY_VERSION, loadCookiePolicyVersion } from './cookie-policy-version.client';
import {
  applyStoredConsentEffects,
  DEFAULT_CHOICES,
  OPEN_PREFERENCES_EVENT,
  persistCookieConsent,
  readConsentCookie,
  writeConsentCookie,
  type BannerState,
  type FetchState,
} from '@/components/legal/cookie-banner-client';

export function CookieBanner({ cinemaHome = false }: { cinemaHome?: boolean } = {}) {
  const pathname = usePathname();
  const isLoginRoute = pathname === '/login';
  const isAdminRoute = pathname?.startsWith('/admin');
  const locale = resolveCookieBannerLocale(pathname);
  const home = cinemaHome && /^\/(?:(?:en|fr|es)\/?)?$/.test(pathname ?? '') ? HOME_COOKIE_BANNER_COPY[locale] : null;
  const copy = home ?? COOKIE_BANNER_COPY[locale];
  const [state, setState] = useState<BannerState>({ ready: false });
  const [showPreferences, setShowPreferences] = useState(false);
  const [fetchState, setFetchState] = useState<FetchState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<ConsentCategory, boolean>>(DEFAULT_CHOICES);
  const manageChoicesButtonRef = useRef<HTMLButtonElement>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);
  const preferencesPanelId = useId();
  const preferencesTitleId = useId();
  const analyticsLabelId = useId();
  const adsLabelId = useId();

  const consent = state.ready ? state.consent : null;
  const version = state.ready ? state.version : null;
  const hasMadeChoice = state.ready && consent !== null && consent.version === version;

  const closePreferences = useCallback(
    (restoreFocus = false) => {
      setShowPreferences(false);
      setDraft(consent ? { ...consent.categories } : { ...DEFAULT_CHOICES });
      if (restoreFocus) {
        requestAnimationFrame(() => {
          const trigger = lastTriggerRef.current;
          if (trigger && trigger.isConnected) {
            trigger.focus();
            return;
          }
          manageChoicesButtonRef.current?.focus();
        });
      }
    },
    [consent]
  );

  const applyPersistedConsent = useCallback((nextConsent: ConsentRecord, nextVersion: string) => {
    setState({ ready: true, version: nextVersion, consent: nextConsent });
    applyStoredConsentEffects(nextConsent);
  }, []);

  const bootstrap = useCallback(async () => {
    try {
      const version = await loadCookiePolicyVersion();
      const stored = parseConsent(readConsentCookie());
      if (stored && stored.version === version) {
        applyPersistedConsent(stored, version);
      } else {
        setState({ ready: true, version, consent: null });
        applyStoredConsentEffects(createDefaultConsent(version, 'banner'));
      }
    } catch (err) {
      console.warn('[cookie-consent] bootstrap failed', err);
      const fallbackVersion = FALLBACK_COOKIE_POLICY_VERSION;
      const stored = parseConsent(readConsentCookie());
      if (stored && stored.version === fallbackVersion) {
        applyPersistedConsent(stored, fallbackVersion);
      } else {
        setState({ ready: true, version: fallbackVersion, consent: null });
        applyStoredConsentEffects(createDefaultConsent(fallbackVersion, 'banner'));
      }
    }
  }, [applyPersistedConsent]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (!state.ready || !showPreferences) return;
    setDraft(consent ? { ...consent.categories } : { ...DEFAULT_CHOICES });
  }, [consent, showPreferences, state.ready]);

  useEffect(() => {
    if (!showPreferences) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      closePreferences(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closePreferences, showPreferences]);

  useEffect(() => {
    const handleOpenPreferences = () => {
      if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
        lastTriggerRef.current = document.activeElement;
      }
      setShowPreferences(true);
    };
    window.addEventListener(OPEN_PREFERENCES_EVENT, handleOpenPreferences);
    return () => window.removeEventListener(OPEN_PREFERENCES_EVENT, handleOpenPreferences);
  }, []);

  const applyConsent = useCallback(
    async (categories: Record<ConsentCategory, boolean>, source: ConsentRecord['source']) => {
      if (!version) return;
      setFetchState('saving');
      setError(null);
      try {
        const base = consent ?? createDefaultConsent(version, source);
        const next = mergeConsent(base, {
          version,
          source,
          timestamp: Date.now(),
          categories,
        });
        writeConsentCookie(next);
        setState({ ready: true, version, consent: next });
        applyStoredConsentEffects(next);
        await persistCookieConsent(next.categories);
        setShowPreferences(false);
      } catch (err) {
        setError(err instanceof Error ? err.message : copy.errors.save);
      } finally {
        setFetchState('idle');
      }
    },
    [consent, copy.errors.save, version]
  );

  const toggleCategory = (category: ConsentCategory) => {
    setDraft((current) => ({
      ...current,
      [category]: !current[category],
    }));
  };

  const handleManageChoicesToggle = () => {
    if (showPreferences) {
      closePreferences();
      return;
    }
    // Safari doesn't focus a button on pointer activation. Restore the actual trigger on Escape.
    lastTriggerRef.current = manageChoicesButtonRef.current;
    setShowPreferences(true);
  };

  const preferencesPanel = (
    <CookiePreferencesPanel
      adsLabelId={adsLabelId}
      analyticsLabelId={analyticsLabelId}
      copy={copy}
      draft={draft}
      fetchState={fetchState}
      panelId={preferencesPanelId}
      titleId={preferencesTitleId}
      onSavePreferences={() => void applyConsent(draft, 'preferences')}
      onToggleCategory={toggleCategory}
    />
  );

  if (!state.ready || isAdminRoute) {
    return null;
  }

  if (hasMadeChoice) {
    return showPreferences ? (
      <div className="cookie-consent-overlay pointer-events-auto fixed bottom-4 left-3 right-3 z-[1095] sm:bottom-4 sm:left-auto sm:right-4 sm:w-[22rem]">
        {preferencesPanel}
      </div>
    ) : null;
  }

  return (
    <>
      {isLoginRoute ? <div aria-hidden="true" className="h-[4.5rem] min-[1200px]:hidden" /> : null}
      <div
        role="region"
        aria-label={copy.title}
        className={clsx(
          'cookie-consent-overlay pointer-events-auto fixed z-[1100] flex justify-center',
          home && 'cookie-consent-home',
          isLoginRoute
            ? 'bottom-1 left-0 right-0 px-3 min-[1200px]:bottom-4 min-[1200px]:left-auto min-[1200px]:right-4 min-[1200px]:w-[22rem] min-[1200px]:px-0'
            : 'bottom-1 left-0 right-0 px-3 sm:bottom-4 sm:left-auto sm:right-4 sm:w-[30rem] sm:px-0'
        )}
      >
        <div
          className={clsx(
            'cookie-consent-surface max-h-[calc(100dvh-2rem)] w-full overflow-y-auto rounded-card border border-border bg-surface p-2 shadow-[var(--shadow-float)] sm:p-4',
            isLoginRoute ? 'max-w-3xl min-[1200px]:max-w-none min-[1200px]:p-4' : 'max-w-3xl'
          )}
        >
          <div className={clsx('flex flex-col gap-3', isLoginRoute ? 'min-[1200px]:flex-col' : 'items-stretch')}>
            <div className="cookie-consent-info flex-1 space-y-0 sm:space-y-1.5">
              {home && <Cookie aria-hidden="true" size={23} strokeWidth={1.6} className="cookie-consent-icon hidden" />}
              <h2
                className={clsx(
                  'hidden text-sm font-semibold text-text-primary',
                  isLoginRoute ? 'min-[1200px]:block' : 'sm:block'
                )}
              >
                {copy.title}
              </h2>
              <p
                className={clsx(
                  'hidden text-xs leading-relaxed text-text-secondary',
                  isLoginRoute ? 'min-[1200px]:block' : 'sm:block'
                )}
              >
                {copy.body}
                {home && (
                  <a className="ms-1" href={home.href} aria-label={`${home.details} · ${copy.title}`}>{home.details}</a>
                )}
              </p>
              <div className="cookie-consent-actions flex flex-wrap items-center gap-1.5 sm:gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void applyConsent({ analytics: true, ads: true }, 'banner')}
                  disabled={fetchState === 'saving'}
                  className="cookie-consent-accept px-3 py-1.5 text-xs sm:px-4"
                >
                  {fetchState === 'saving' ? copy.actions.saving : copy.actions.acceptAll}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void applyConsent({ analytics: false, ads: false }, 'banner')}
                  disabled={fetchState === 'saving'}
                  className="cookie-consent-reject border-border px-3 py-1.5 text-xs text-text-primary sm:px-4"
                >
                  {copy.actions.rejectAll}
                </Button>
                <Button
                  ref={manageChoicesButtonRef}
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={handleManageChoicesToggle}
                  aria-expanded={showPreferences}
                  aria-controls={preferencesPanelId}
                  className="cookie-consent-manage px-2 py-1.5 text-xs font-medium text-text-secondary underline underline-offset-4"
                >
                  {showPreferences ? copy.actions.hideChoices : copy.actions.manageChoices}
                </Button>
              </div>
              {error ? <p role="alert" className="text-xs text-[var(--warning)]">{error}</p> : null}
            </div>
            {showPreferences ? preferencesPanel : null}
          </div>
        </div>
      </div>
    </>
  );
}
