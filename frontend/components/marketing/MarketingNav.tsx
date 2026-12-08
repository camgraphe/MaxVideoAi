'use client';

import Image from 'next/image';
import clsx from 'clsx';
import { Suspense, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Link, usePathname } from '@/i18n/navigation';
import { useI18n } from '@/lib/i18n/I18nProvider';
import { LanguageToggle } from '@/components/marketing/LanguageToggle';
import { Button } from '@/components/ui/Button';
import { MarketingAccountMenu } from '@/components/marketing/MarketingAccountMenu';
import { MarketingDesktopNav, MarketingDesktopSectionLinks } from '@/components/marketing/MarketingDesktopNav';
import { MarketingMobileMenu } from '@/components/marketing/MarketingMobileMenu';
import { consumeLogoutIntent, setLogoutIntent } from '@/lib/logout-intent';
import { clearLastKnownAccount, readLastKnownUserId, writeLastKnownUserId } from '@/lib/last-known';
import { hasSupabaseAuthCookie, installSupabaseAuthClientGate } from '@/lib/supabase-session-hint';
import type { MarketingHeaderNavigation } from '@/config/public-marketing-navigation';
import { buildLoginHref } from '@/lib/auth-entry-href';

type MarketingNavProps = {
  navigation: MarketingHeaderNavigation;
  initialEmail?: string | null;
  initialIsAdmin?: boolean;
};

export function MarketingNav({ navigation: { links, dropdowns }, initialEmail = null, initialIsAdmin = false }: MarketingNavProps) {
  const pathname = usePathname();
  const isCompanyTrustHub = /^\/(?:fr\/|es\/)?company\/?$/.test(pathname ?? '');
  const isHomePage = /^\/(?:fr|es)?\/?$/.test(pathname ?? '');
  const { locale, t } = useI18n();
  const [email, setEmail] = useState<string | null>(initialEmail);
  const [isAdmin, setIsAdmin] = useState(Boolean(initialIsAdmin));
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [desktopDropdownOpen, setDesktopDropdownOpen] = useState<string | null>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const mobileMenuId = useId();
  const previousPathname = useRef(pathname);
  const hideMobileMenu = useCallback(() => mobileMenuRef.current?.hidePopover?.(), []);
  const avatarRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const desktopDropdownCloseTimeout = useRef<number | null>(null);
  const brand = t('nav.brand', 'MaxVideoAI') ?? 'MaxVideoAI';
  const compactBrand = brand.replace(/\s+/g, '');
  const login = t('nav.login', 'Log in');
  const cta = t('nav.startCreating', 'Start creating');
  const generateLabel = t('nav.cta', 'Generate');
  const loginLabelMobile = locale === 'fr' ? 'Connexion' : locale === 'es' ? 'Entrar' : 'Log in';
  const generateLabelMobile = locale === 'fr' ? 'Générer' : locale === 'es' ? 'Generar' : 'Generate';
  const creatorsLink = links.find(item => item.key === 'creators');
  const loginNextPath = creatorsLink && pathname === creatorsLink.href ? '/fr/createurs' : '/app';
  const loginHref = buildLoginHref({ mode: 'signin', nextPath: loginNextPath, locale });
  const isAuthenticated = Boolean(email);

  const handleAdminNavigation = (event: React.MouseEvent<HTMLAnchorElement>) => {
    setAccountMenuOpen(false);
    event.preventDefault();
    window.location.assign('/admin');
  };

  useEffect(() => {
    // Public art direction is independent of the visitor's workspace preference.
    document.documentElement.removeAttribute('data-theme');
  }, [pathname]);

  useEffect(() => {
    let mounted = true;
    const fetchAccountState = async (token?: string | null) => {
      if (!token) {
        setIsAdmin(false);
        return;
      }
      const headers = { Authorization: `Bearer ${token}` };
      try {
        const [adminRes] = await Promise.all([fetch('/api/admin/access', { headers, cache: 'no-store' })]);
        const adminJson = await adminRes.json().catch(() => null);
        if (!mounted) return;
        const nextAdmin = Boolean(adminRes.ok && adminJson?.ok);
        setIsAdmin(nextAdmin);
      } catch {
        // Keep last known values on transient failures.
      }
    };

    const markLoggedOut = () => {
      clearLastKnownAccount();
      writeLastKnownUserId(null);
      setEmail(null);
      setIsAdmin(false);
      setAccountMenuOpen(false);
    };

    const applySession = (session: Session | null) => {
      if (!mounted) return null;
      const userId = session?.user?.id ?? null;
      if (userId) {
        writeLastKnownUserId(userId);
      }
      setEmail(session?.user?.email ?? null);
      return userId;
    };

    const logoutIntentActive = consumeLogoutIntent();
    if (logoutIntentActive) {
      markLoggedOut();
    }

    let unsubscribeAuth: (() => void) | null = null;

    const startAuthClient = () => {
      void import('@/lib/supabaseClient')
        .then(({ supabase }) => supabase.auth.getSession().then(({ data }) => ({ supabase, data })))
        .then(async ({ supabase, data }) => {
          if (logoutIntentActive) {
            await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
            return;
          }
          const session = data.session ?? null;
          applySession(session);
          if (!mounted) return;
          void fetchAccountState(session?.access_token);

          const { data: subscription } = supabase.auth.onAuthStateChange(async (event, session) => {
            const eventType = event as string;
            if (eventType === 'SIGNED_OUT' || eventType === 'USER_DELETED') {
              markLoggedOut();
              return;
            }
            if (logoutIntentActive) return;
            applySession(session ?? null);
            void fetchAccountState(session?.access_token);
          });
          unsubscribeAuth = () => subscription.subscription.unsubscribe();
        })
        .catch(() => {
          if (mounted) {
            setEmail(initialEmail);
            setIsAdmin(Boolean(initialIsAdmin));
          }
        });
    };

    const stopAuthClientGate = installSupabaseAuthClientGate({
      hasSessionHint: () =>
        logoutIntentActive ||
        Boolean(initialEmail) ||
        Boolean(readLastKnownUserId()) ||
        hasSupabaseAuthCookie(),
      startAuthClient,
    });

    return () => {
      mounted = false;
      stopAuthClientGate();
      unsubscribeAuth?.();
    };
  }, [initialEmail, initialIsAdmin]);

  const signOut = ({ closeAccountMenu, closeMobileMenu }: { closeAccountMenu?: boolean; closeMobileMenu?: boolean } = {}) => {
    if (closeAccountMenu) {
      setAccountMenuOpen(false);
    }
    if (closeMobileMenu) {
      hideMobileMenu();
    }
    setLogoutIntent();
    setEmail(null);
    clearLastKnownAccount();
    writeLastKnownUserId(null);
    void import('@/lib/supabaseClient')
      .then(({ supabase }) => supabase.auth.signOut({ scope: 'local' }))
      .catch(() => undefined);
    const payload = JSON.stringify({});
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      navigator.sendBeacon('/api/auth/signout', blob);
    } else {
      void fetch('/api/auth/signout', {
        method: 'POST',
        credentials: 'include',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      }).catch(() => undefined);
    }
    window.location.href = '/';
  };

  useEffect(() => {
    if (!accountMenuOpen) {
      return;
    }
    const handlePointer = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (avatarRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setAccountMenuOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('touchstart', handlePointer, { passive: true });
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('touchstart', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [accountMenuOpen]);

  useEffect(() => {
    // A native opening may precede hydration. Only a real route change closes it.
    if (previousPathname.current === pathname) return;
    previousPathname.current = pathname;
    hideMobileMenu();
    setDesktopDropdownOpen(null);
    if (desktopDropdownCloseTimeout.current) {
      window.clearTimeout(desktopDropdownCloseTimeout.current);
      desktopDropdownCloseTimeout.current = null;
    }
  }, [pathname, hideMobileMenu]);

  const closeDesktopDropdown = useCallback((delay = 0) => {
    if (desktopDropdownCloseTimeout.current) {
      window.clearTimeout(desktopDropdownCloseTimeout.current);
      desktopDropdownCloseTimeout.current = null;
    }
    if (delay <= 0) {
      setDesktopDropdownOpen(null);
      return;
    }
    desktopDropdownCloseTimeout.current = window.setTimeout(() => {
      setDesktopDropdownOpen(null);
      desktopDropdownCloseTimeout.current = null;
    }, delay);
  }, []);

  const openDesktopDropdown = useCallback((key: string) => {
    if (desktopDropdownCloseTimeout.current) window.clearTimeout(desktopDropdownCloseTimeout.current);
    setDesktopDropdownOpen(key);
  }, []);

  const initials = useMemo(() => {
    if (!email) return '?';
    const [namePart] = email.split('@');
    if (!namePart) return email.slice(0, 2).toUpperCase();
    const tokens = namePart
      .replace(/[^a-zA-Z0-9]+/g, ' ')
      .trim()
      .split(' ')
      .filter(Boolean);
    if (tokens.length >= 2) {
      return (tokens[0][0] + tokens[1][0]).toUpperCase();
    }
    return namePart.slice(0, 2).toUpperCase();
  }, [email]);

  if (isCompanyTrustHub) {
    return null;
  }

  return (
    <>
    <header className={clsx('sticky top-0 z-40 border-b border-hairline bg-surface dark:bg-surface-glass-90 dark:backdrop-blur-xl', isHomePage && 'home-monochrome', creatorsLink && 'marketing-header-with-creators')}>
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="marketing-header-brand-group flex items-center gap-3 sm:gap-6">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="marketing-menu-invoker min-h-0 h-9 w-9 shrink-0 rounded-full border border-hairline bg-surface p-2 text-text-primary hover:bg-surface-2 lg:hidden"
            aria-label={t('nav.mobileToggle', 'Open menu')}
            popoverTarget={mobileMenuId}
            aria-haspopup="dialog"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </Button>
          <Link
            href="/"
            prefetch={false}
            aria-label={brand}
            className="marketing-header-brand flex items-center gap-1.5 text-text-primary whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg sm:gap-2"
          >
            <Image
              src="/assets/branding/logo-mark.svg"
              alt=""
              aria-hidden="true"
              width={28}
              height={28}
              className="h-7 w-7 shrink-0"
              priority
            />
            <span className="text-sm font-semibold tracking-tight max-[420px]:sr-only sm:text-lg">{compactBrand}</span>
          </Link>
          {/* Keep the SSR desktop links independent of a first touch on the mobile menu. */}
          <Suspense fallback={<MarketingDesktopSectionLinks links={links} dropdowns={dropdowns} pathname={pathname} locale={locale} t={t} />}>
            <MarketingDesktopNav
              locale={locale}
              desktopDropdownOpen={desktopDropdownOpen}
              dropdowns={dropdowns}
              links={links}
              pathname={pathname}
              t={t}
              onCloseDesktopDropdown={closeDesktopDropdown}
              onOpenDesktopDropdown={openDesktopDropdown}
            />
          </Suspense>
        </div>
        <div className="marketing-header-account flex items-center gap-2 whitespace-nowrap sm:gap-3 lg:gap-4">
          <div className="hidden items-center gap-1 md:flex">
            <LanguageToggle variant="icon" />

          </div>
          {isAuthenticated ? (
            <>
              <Link
                href="/app"
                prefetch={false}
                className="inline-flex h-9 items-center rounded-pill border border-hairline px-3 text-xs font-semibold text-text-primary shadow-card transition hover:border-text-muted hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg dark:border-white dark:bg-white dark:text-[#030712] dark:shadow-[0_14px_32px_rgba(255,255,255,0.14)] dark:hover:border-white dark:hover:bg-slate-100 dark:hover:text-[#030712] sm:h-auto sm:px-4 sm:py-2 sm:text-sm"
              >
                <span className="sm:hidden">{generateLabelMobile}</span>
                <span className="hidden sm:inline">{generateLabel}</span>
              </Link>
              <MarketingAccountMenu
                accountMenuOpen={accountMenuOpen}
                avatarRef={avatarRef}
                email={email ?? ''}
                initials={initials}
                isAdmin={isAdmin}
                menuRef={menuRef}
                t={t}
                onAdminNavigation={handleAdminNavigation}
                onCloseAccountMenu={() => setAccountMenuOpen(false)}
                onSignOut={() => signOut({ closeAccountMenu: true })}
                onToggleAccountMenu={() => setAccountMenuOpen((prev) => !prev)}
              />
            </>
          ) : (
            <>
              <Link
                href={loginHref}
                prefetch={false}
                className="inline-flex min-h-11 items-center text-[11px] font-medium text-text-secondary transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg sm:text-sm"
                data-analytics-event="cta_click"
                data-analytics-cta-name="marketing_nav_login"
                data-analytics-cta-location="marketing_nav_desktop"
                data-analytics-target-family="auth"
              >
                <span className="sm:hidden">{loginLabelMobile}</span>
                <span className="hidden sm:inline">{login}</span>
              </Link>
              <Link
                href="/app"
                prefetch={false}
                className="inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-[image:var(--brand-gradient)] px-2.5 py-2 text-[11px] font-semibold text-on-brand shadow-[var(--shadow-brand-button)] transition hover:bg-[image:var(--brand-gradient-strong)] active:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg sm:min-h-[48px] sm:rounded-input sm:px-6 sm:py-3 sm:text-sm"
                data-analytics-event="cta_click"
                data-analytics-cta-name="marketing_nav_start_app"
                data-analytics-cta-location="marketing_nav_desktop"
                data-analytics-target-family="workspace"
              >
                <span>{cta}</span>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
      <MarketingMobileMenu
          cta={cta ?? 'Start creating'}
          dropdowns={dropdowns}
          generateLabel={generateLabel ?? 'Generate'}
          isAuthenticated={isAuthenticated}
          links={links}
          login={{ label: login ?? 'Log in', href: loginHref }}
          menuId={mobileMenuId}
          menuRef={mobileMenuRef}
          pathname={pathname}
          t={t}
          onClose={hideMobileMenu}
          onSignOut={() => signOut({ closeMobileMenu: true })}
        />
    </>
  );
}
