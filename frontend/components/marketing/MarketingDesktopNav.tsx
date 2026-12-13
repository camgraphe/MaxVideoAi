'use client';

import { EditorialDropdown } from './EditorialDropdown';
import clsx from 'clsx';
import { memo, useEffect, useRef } from 'react';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/locales';
import { localizeMarketingNavHref, localizeMarketingPathname } from '@/lib/i18n/marketing-locale-switch';
import { integrationLabel, MarketingNavEntryContent } from '@/components/marketing/MarketingNavEntryContent';
import type { MarketingHeaderNavigation } from '@/config/public-marketing-navigation';

type MarketingTranslate = <T = unknown>(key: string, fallback?: T) => T | undefined;
type Props = {
  dropdowns: MarketingHeaderNavigation['dropdowns'];
  desktopDropdownOpen: string | null;
  links: MarketingHeaderNavigation['links'];
  locale: AppLocale;
  pathname: string | null;
  t: MarketingTranslate;
  onCloseDesktopDropdown: (delay?: number) => void;
  onOpenDesktopDropdown: (key: string) => void;
};

// A streamed menu needs JavaScript to reveal its full subtree. Keep the six
// section destinations usable in the original desktop document while it waits.
export function MarketingDesktopSectionLinks({ links, dropdowns, pathname, locale, t }:
  Pick<Props, 'links' | 'dropdowns' | 'pathname' | 't'> & { locale: AppLocale }) {
  return (
    <nav aria-label={t('nav.primaryNavigation', 'Main navigation')} className="marketing-desktop-nav marketing-section-links hidden lg:flex">
      {links.map(item => (
        <a key={item.key} href={localizeMarketingPathname(item.href, locale)} className="marketing-nav-trigger"
          aria-current={pathname === item.href ? 'page' : undefined}>
          {dropdowns[item.key]?.triggerLabel ?? t<string>(`nav.linkLabels.${item.key}`, item.key)}
          {item.key === 'connect' ? <span className="marketing-mcp-tag">{dropdowns[item.key]?.triggerLabel ? t('nav.badges.new', 'New') : 'MCP'}</span> : null}
          {dropdowns[item.key] ? <span aria-hidden="true" className="inline-block size-3" /> : null}
        </a>
      ))}
    </nav>
  );
}

// Mobile/account state must not rebuild the unchanged, CSS-hidden desktop menus.
// Keep all links server-rendered; actual desktop, route and locale changes still render.
// Decorative DOM waits until the panel becomes visible.
export const MarketingDesktopNav = memo(function MarketingDesktopNav({ desktopDropdownOpen, dropdowns, links, locale, pathname, t, onCloseDesktopDropdown, onOpenDesktopDropdown }: Props) {
  const navRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onCloseDesktopDropdown);
  closeRef.current = onCloseDesktopDropdown;
  useEffect(() => {
    if (!desktopDropdownOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!navRef.current?.contains(event.target as Node)) closeRef.current(0);
    };
    const mobile = window.matchMedia('(max-width: 1023px)');
    const reset = () => { if (mobile.matches) closeRef.current(0); };
    document.addEventListener('pointerdown', closeOutside);
    mobile.addEventListener('change', reset);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      mobile.removeEventListener('change', reset);
    };
  }, [desktopDropdownOpen]);

  return <nav ref={navRef} aria-label={t('nav.primaryNavigation', 'Main navigation')} className="marketing-desktop-nav hidden lg:flex">
    {links.map(item => {
      const dropdown = dropdowns[item.key];
      const label = dropdown?.triggerLabel ?? t<string>(`nav.linkLabels.${item.key}`, item.key) ?? item.key;
      const active = pathname === item.href || pathname?.startsWith(`${item.href}/`) || dropdown?.items.some(entry => typeof entry.href === 'string' && (pathname === entry.href || pathname?.startsWith(`${entry.href}/`)));
      if (!dropdown) return <Link key={item.key} href={item.href} prefetch={false} className="marketing-nav-trigger" aria-current={active ? 'page' : undefined}>{label}</Link>;
      const isOpen = desktopDropdownOpen === item.key;
      const panelId = `marketing-${item.key}-dropdown`;
      const twoColumns = dropdown.desktopColumns === 2 || item.key === 'compare';
      return <div key={item.key} className="marketing-nav-item"
        onMouseEnter={() => onOpenDesktopDropdown(item.key)}
        onMouseLeave={() => onCloseDesktopDropdown(160)}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onCloseDesktopDropdown(0); }}
        onKeyDown={event => {
          if (event.key === 'Escape') {
            event.preventDefault(); onCloseDesktopDropdown(0);
            event.currentTarget.querySelector<HTMLButtonElement>('.marketing-nav-trigger')?.focus();
          }
        }}>
        <button type="button" className={clsx('marketing-nav-trigger', active && 'is-active')} aria-expanded={isOpen} aria-controls={panelId}
          onClick={event => event.detail === 0 && isOpen ? onCloseDesktopDropdown(0) : onOpenDesktopDropdown(item.key)}
          onKeyDown={event => { if (event.key === 'ArrowDown') { event.preventDefault(); onOpenDesktopDropdown(item.key); } }}>
          {label}{item.key === 'connect' ? <span className="marketing-mcp-tag">{dropdowns[item.key]?.triggerLabel ? t('nav.badges.new', 'New') : 'MCP'}</span> : null}<ChevronDown size={12} aria-hidden="true" />
        </button>
        <div id={panelId} className="marketing-mega-menu" data-editorial={dropdown.panel ? true : undefined} hidden={!isOpen}>
          {dropdown.panel ? (
            <EditorialDropdown menuKey={item.key} dropdown={dropdown} panel={dropdown.panel} locale={locale}
              t={t} visible={isOpen} onClose={() => onCloseDesktopDropdown(0)} />
          ) : <>
          <header className="marketing-mega-heading"><div><p>{t(`nav.dropdown.${item.key}.heading`, dropdown.heading)}</p><span>{t(`nav.dropdown.${item.key}.intro`, dropdown.intro)}</span></div>
            {!dropdown.allLinkInItems ? <Link href={dropdown.allHref} prefetch={false} onClick={() => onCloseDesktopDropdown(0)}>{t(dropdown.allLabelKey, dropdown.allLabelFallback)}{isOpen ? <ArrowUpRight size={16} aria-hidden="true" /> : null}</Link> : null}
          </header>
          <div className={clsx('marketing-mega-content', dropdown.sections?.length && 'has-aside')}>
            <div className={clsx('marketing-mega-links', twoColumns && 'two-columns')}>
              {dropdown.items.map(entry => {
                const translated = t<string>(`nav.dropdown.${item.key}.items.${entry.key}`, entry.label) ?? entry.label;
                const entryLabel = dropdown.triggerLabel && entry.key === 'chatgpt' ? integrationLabel(translated, locale) : translated;
                const badgeLabel = entry.badge ? t<string>(`nav.badges.${entry.badge}`, entry.badge) : undefined;
                const description = entry.description ? t<string>(`nav.dropdown.${item.key}.descriptions.${entry.key}`, entry.description) : undefined;
                return <Link key={entry.key} href={entry.href} prefetch={false} onClick={() => onCloseDesktopDropdown(0)} className={clsx('marketing-mega-link', entry.emphasized && 'marketing-menu-featured')}>
                  <MarketingNavEntryContent entry={entry} label={entryLabel} badgeLabel={badgeLabel} showModelLogo={item.key === 'models'} showDecoration={isOpen} />
                  {description ? <small>{description}</small> : null}
                </Link>;
              })}
            </div>
            {dropdown.sections?.length ? <aside className="marketing-mega-aside">{dropdown.sections.map(section => <div key={section.key}>
              {!section.hideTitle ? <p className="marketing-menu-caption">{section.titleKey ? t(section.titleKey, section.titleFallback) : section.titleFallback}</p> : null}
              {section.items.map(entry => <Link key={entry.key} href={localizeMarketingNavHref(entry.href, locale)} prefetch={false} onClick={() => onCloseDesktopDropdown(0)} className={clsx('marketing-aside-link', entry.emphasized && 'font-semibold text-text-primary')}>
                <MarketingNavEntryContent entry={entry} label={t<string>(`nav.dropdown.${item.key}.sections.${section.key}.items.${entry.key}`, entry.label) ?? entry.label} showModelLogo={false} showDecoration={isOpen} />{isOpen ? <ArrowUpRight size={13} aria-hidden="true" /> : null}
              </Link>)}
            </div>)}</aside> : null}
          </div>
          </>}
        </div>
      </div>;
    })}
  </nav>;
});
