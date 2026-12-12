'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useImperativeHandle, useRef, useState, type MouseEvent, type MutableRefObject, type ReactNode } from 'react';
import { AppLanguageToggle } from '@/components/AppLanguageToggle';
import { MARKETING_TOP_NAV_LINKS } from '@/config/navigation';
import { getPathname } from '@/i18n/navigation';
import { useI18n } from '@/lib/i18n/I18nProvider';
import { AppAppearanceControl } from './AppAppearanceControl.client';
import { AppGlyph } from './AppGlyph';
import { AppMenuIcon } from './AppMenuIcon';
import { AppAssistantConnections } from './AppAssistantConnections';
import { AppMcpShortcuts } from './AppMcpShortcuts.client';
import { appNavLabel, canShowStudioNavigation, getAppMenuItems, type AppNavItem } from './app-navigation';
import { groupAppMenu, menuViewLabels, type MenuView } from './app-menu-directory';

const grouped = process.env.NEXT_PUBLIC_MAXVIDEOAI_APP_MENU === 'v3';

type AppSiteMenuCommonProps = {
  email: string | null;
  authResolved: boolean;
  isAdmin: boolean;
  signinHref: string;
  signupHref: string;
  onSignOut: () => void;
};

type Props = AppSiteMenuCommonProps & {
  children: ReactNode;
};

type AppSiteMenuButtonProps = AppSiteMenuCommonProps & {
  controllerRef?: MutableRefObject<AppSiteMenuController | null>;
  onAppNavigate?: (href: string) => void | Promise<void>;
  studioVisible?: boolean;
};

type AppSiteMenuController = {
  open: (trigger: HTMLElement, view?: MenuView) => void;
};

const titleId = 'app-header-site-menu-title';

export function AppSiteMenuButton({ email, authResolved, isAdmin, signinHref, signupHref, onSignOut, controllerRef, onAppNavigate, studioVisible }: AppSiteMenuButtonProps) {
  const { locale, t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const copy = locale === 'fr'
    ? { menu: 'Menu', openMenu: 'Ouvrir le menu MaxVideoAI', close: 'Fermer', site: 'Explorer MaxVideoAI', app: 'Application', preferences: 'Préférences', language: 'Langue', theme: 'Apparence', signIn: 'Connexion', signUp: 'Créer un compte', signOut: 'Déconnexion', assistants: 'Assistants', account: 'Compte', newTab: 'nouvel onglet' }
    : locale === 'es'
      ? { menu: 'Menú', openMenu: 'Abrir el menú de MaxVideoAI', close: 'Cerrar', site: 'Explorar MaxVideoAI', app: 'Aplicación', preferences: 'Preferencias', language: 'Idioma', theme: 'Apariencia', signIn: 'Entrar', signUp: 'Crear cuenta', signOut: 'Cerrar sesión', assistants: 'Asistentes', account: 'Cuenta', newTab: 'pestaña nueva' }
      : { menu: 'Menu', openMenu: 'Open MaxVideoAI menu', close: 'Close', site: 'Explore MaxVideoAI', app: 'Application', preferences: 'Preferences', language: 'Language', theme: 'Appearance', signIn: 'Sign in', signUp: 'Create account', signOut: 'Sign out', assistants: 'Assistants', account: 'Account', newTab: 'new tab' };
  const path = usePathname();
  const labels = menuViewLabels(locale);
  const [view, setView] = useState<MenuView>('workspace');
  const [menuReady, setMenuReady] = useState(!grouped);
  const select = (next: MenuView) => {
    setView(next);
    bodyRef.current?.scrollTo({ top: 0 });
  };
  const open = (trigger: HTMLElement, next: MenuView = 'workspace') => {
    select(next);
    openerRef.current = trigger;
    dialogRef.current?.showModal();
    bodyRef.current?.scrollTo({ top: 0 });
  };
  useImperativeHandle(controllerRef, () => ({ open }));
  const close = () => dialogRef.current?.close();
  useEffect(() => {
    const dialog = dialogRef.current;
    const restoreFocus = () => openerRef.current?.focus();
    dialog?.addEventListener('close', restoreFocus);
    // The trigger is rendered before hydration, independently of the editor and account.
    setMenuReady(true);
    return () => dialog?.removeEventListener('close', restoreFocus);
  }, []);
  const handleAppNavigate = (event: MouseEvent<HTMLAnchorElement>, href: string) => {
    const opensSeparateContext = event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (!onAppNavigate || opensSeparateContext) {
      close();
      return;
    }
    event.preventDefault();
    close();
    void onAppNavigate(href);
  };
  const topPaths = { models: '/models', examples: '/examples', compare: '/ai-video-engines', tools: '/tools', pricing: '/pricing', blog: '/blog' } as const;
  const publicLinks: { key: string; label: string; href: (typeof topPaths)[keyof typeof topPaths] | '/' | '/integrations/claude' | '/integrations/chatgpt' | '/integrations/codex' }[] = [
    { key: 'home', label: locale === 'fr' ? 'Accueil' : locale === 'es' ? 'Inicio' : 'Home', href: '/' },
    ...MARKETING_TOP_NAV_LINKS.map((item) => ({ ...item, href: topPaths[item.key], label: t(`nav.linkLabels.${item.key}`, item.key) ?? item.key })),
  ];
  const items = getAppMenuItems(undefined, studioVisible ?? canShowStudioNavigation());
  const sections = groupAppMenu(items);
  const entry = (item: AppNavItem) => (
    <Link key={item.id} href={item.href} prefetch={false}
      aria-current={grouped && path === item.href ? 'page' : undefined}
      onClick={event => handleAppNavigate(event, item.href)}>
      {grouped ? <AppMenuIcon item={item} /> : <AppGlyph name={item.glyph} />}
      <span>{grouped && item.id === 'billing' ? labels.billing : appNavLabel(item, locale)}</span>
    </Link>
  );
  return (
    <>
      <button className="app-site-trigger" type="button" disabled={!menuReady} aria-label={copy.openMenu} aria-haspopup="dialog" onClick={(event) => open(event.currentTarget)}>
        <Image src="/assets/branding/logo-mark.svg" width={28} height={28} alt="" aria-hidden="true" />
        <span><strong>MaxVideoAI</strong><small>{copy.menu}</small></span><AppGlyph name="menu" />
      </button>
      <dialog ref={dialogRef} className="app-site-dialog" data-directory={grouped ? 'v3' : undefined} aria-labelledby={titleId} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
        <div className="app-site-dialog-heading"><h2 id={titleId}>MaxVideoAI</h2><button type="button" onClick={close} autoFocus>{copy.close} ×</button></div>
        <section className="app-site-preferences" aria-labelledby={`${titleId}-preferences`}><h3 id={`${titleId}-preferences`}>{copy.preferences}</h3>
          <div><span>{copy.language}</span><AppLanguageToggle /></div>
          <div><span>{copy.theme}</span><AppAppearanceControl locale={locale} /></div>
        </section>
        {grouped && <div className="app-directory-switch" role="group" aria-label={copy.menu}>
          {(['workspace', 'account', 'explore'] as const).map(key =>
            <button type="button" key={key} aria-pressed={key === view} aria-controls={`${titleId}-body`} onClick={() => select(key)}>
              {labels[key]}
            </button>)}
        </div>}
        <div ref={bodyRef} id={`${titleId}-body`} className="app-site-dialog-body">
          {grouped && view === 'workspace' && <>
            <nav className="app-complete-menu app-directory-create" aria-label={labels.workspace}>
              {sections.create.map(entry)}
            </nav>
            <section><h3>{labels.projects}</h3>
              <nav className="app-complete-menu" aria-label={labels.projects}>{sections.projects.map(entry)}</nav>
            </section>
            {sections.tools.length > 0 && <section><h3>{labels.tools}</h3>
              <nav className="app-complete-menu" aria-label={labels.tools}>{sections.tools.map(entry)}</nav>
            </section>}
          </>}
          {(!grouped || view === 'explore') && <AppAssistantConnections locale={locale} onNavigate={close} compact={grouped} />}
          {(!grouped || view === 'account') && <section aria-labelledby={`${titleId}-app`}>
            <h3 id={`${titleId}-app`}>{grouped ? copy.account : copy.app}</h3>
            <nav className="app-complete-menu" aria-label={grouped ? copy.account : copy.app}>
              {(grouped ? sections.account : items).map(entry)}
              {isAdmin ? <Link href="/admin" prefetch={false} onClick={(event) => { if (onAppNavigate) handleAppNavigate(event, '/admin'); else { event.preventDefault(); close(); window.location.assign('/admin'); } }}><AppGlyph name="settings" /><span>Admin</span></Link> : null}
            </nav>
          </section>}
          {(!grouped || view === 'explore') && <section aria-labelledby={`${titleId}-site`}><h3 id={`${titleId}-site`}>{copy.site}</h3>
            <nav className="app-public-menu" aria-label={copy.site}>
              {publicLinks.map((item) => <Link key={item.key} href={getPathname({ locale, href: item.href })} prefetch={false} target="_blank" rel="noopener noreferrer" onClick={close}><span>{item.label}</span><AppGlyph name="external" /><span className="sr-only"> ({copy.newTab})</span></Link>)}
            </nav>
          </section>}
          {(!grouped || view === 'account') && <div className="app-site-auth">
            {email ? <><span>{email}</span><button type="button" onClick={() => { close(); onSignOut(); }}>{copy.signOut}</button></>
              : authResolved ? <><Link href={signinHref} prefetch={false} onClick={close}>{copy.signIn}</Link><Link href={signupHref} prefetch={false} onClick={close}>{copy.signUp}</Link></> : null}
          </div>}
        </div>
      </dialog>
    </>
  );
}

export function AppSiteMenu({ children, ...props }: Props) {
  const { locale, t } = useI18n();
  const controllerRef = useRef<AppSiteMenuController | null>(null);
  const copy = locale === 'fr'
    ? { account: 'Compte', signIn: 'Connexion' }
    : locale === 'es'
      ? { account: 'Cuenta', signIn: 'Entrar' }
      : { account: 'Account', signIn: 'Sign in' };
  return (
    <>
      <AppSiteMenuButton {...props} controllerRef={controllerRef} />
      <div className="app-header-actions">
        <AppMcpShortcuts locale={locale} />
        {children}
        <div className="app-header-account">
          {props.email ? <button type="button" onClick={(event) => controllerRef.current?.open(event.currentTarget, 'account')} aria-haspopup="dialog"><AppGlyph name="settings" /><span>{copy.account}</span></button>
            : props.authResolved ? <Link href={props.signinHref} prefetch={false}>{copy.signIn}</Link>
              : <span role="status" aria-label={t('workspace.header.loading', 'Loading account')}>…</span>}
        </div>
      </div>
    </>
  );
}
