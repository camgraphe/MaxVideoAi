import Image from 'next/image';
import NextLink from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import type { MarketingNavDropdown, MarketingNavItem } from '@/config/navigation';
import type { CinemaPanel } from '@/config/cinema-dropdowns';
import type { AppLocale } from '@/i18n/locales';
import { Link } from '@/i18n/navigation';
import { localizeMarketingHref, localizeMarketingNavHref } from '@/lib/i18n/marketing-locale-switch';
import { integrationLabel, MarketingNavEntryContent } from './MarketingNavEntryContent';

type Props = {
  menuKey: string;
  dropdown: MarketingNavDropdown;
  panel: CinemaPanel;
  locale: AppLocale;
  t: <T = unknown>(key: string, fallback?: T) => T | undefined;
  visible: boolean;
  mobile?: boolean;
  onClose: () => void;
};

// Keep every text link in the server HTML. Only decorate an open menu.
function EntryMark({ entry, menuKey }: { entry: MarketingNavItem; menuKey: string }) {
  const { key } = entry;
  if (menuKey === 'tools') {
    return entry.logo ? <Image className="fly-tool" src={entry.logo} alt="" aria-hidden="true" width={28} height={24} /> : null;
  }
  if (menuKey !== 'models' && menuKey !== 'examples') return null;
  if (key === 'flux' || key.startsWith('flux-')) return <span aria-hidden="true" className="fly-letter">F</span>;
  if (key === 'happy-horse') return <span aria-hidden="true" className="fly-letter fly-horse">H</span>;
  if (key === 'nano-banana-3' || key === 'gemini-omni-flash') {
    return <Image className={key === 'nano-banana-3' ? 'fly-banana' : undefined}
      src="/brand/partners/mcp/gemini-mark.svg" width={20} height={20} alt="" aria-hidden="true" />;
  }
  if (key.startsWith('gpt-image-')) return <Image src="/brand/partners/openai/openai-mark-light.svg" width={20} height={20} alt="" aria-hidden="true" />;
  return null;
}

function FeatureArt({ feature }: Pick<CinemaPanel, 'feature'>) {
  if (feature.logo) {
    return <span className="fly-still"><Image src={feature.logo} width={480} height={255}
      sizes="(max-width: 1023px) 140px, (max-width: 1800px) 25vw, 480px" alt="" aria-hidden="true" /></span>;
  }
  return <span className="fly-plugin" aria-hidden="true">
    <Image src="/brand/partners/openai/openai-mark-light.svg" width={80} height={80} alt="" aria-hidden="true" />
    <Image src="/assets/branding/logo-mark.svg" width={80} height={80} alt="" aria-hidden="true" />
  </span>;
}

export function EditorialDropdown({ panel, dropdown, menuKey, t, locale, visible, mobile, onClose }: Props) {
  const { feature, columns, shortcuts, install } = panel;
  const allLinkFirst = mobile && !dropdown.mobileAllLinkAfterItems;
  const arrow = visible ? <ArrowUpRight size={16} aria-hidden="true" /> : null;

  const localizedFragment = (href: MarketingNavItem['href']) =>
    typeof href === 'string' && href.includes('#') ? localizeMarketingHref(href, locale) : href;
  const allLink = (
    <Link href={dropdown.allHref} prefetch={false} onClick={onClose} className="fly-all">
      {t(dropdown.allLabelKey, dropdown.allLabelFallback)}{arrow}
    </Link>
  );

  function entryLink(entry: MarketingNavItem) {
    const { key, href } = entry;
    const source = dropdown.sections?.find(group => group.items.some(item => item.key === key));
    const prefix = source ? `nav.dropdown.${menuKey}.sections.${source.key}` : `nav.dropdown.${menuKey}`;
    const labelKey = menuKey === 'examples' && columns[2]?.items.includes(entry)
      ? 'nav.dropdown.models.sections.useCaseGuides' : prefix;
    const label = t<string>(`${labelKey}.items.${key}`, entry.label) ?? entry.label;
    const badge = entry.badge && t<string>(`nav.badges.${entry.badge}`, entry.badge);
    if (href === '/account/connections') {
      return <NextLink key={key} href={href} prefetch={false} className="fly-link" onClick={onClose}>{label}</NextLink>;
    }
    const showBrand = menuKey === 'connect' ? !!entry.logo
      : (menuKey === 'models' || menuKey === 'examples') && !entry.icon && !key.startsWith('flux') && key !== 'happy-horse';
    return <Link key={key} className="fly-link" href={localizeMarketingNavHref(localizedFragment(href), locale)}
      prefetch={false} onClick={onClose} data-entry={key}>
      {visible && <EntryMark entry={entry} menuKey={menuKey} />}
      <MarketingNavEntryContent entry={entry} label={key === 'chatgpt' ? integrationLabel(label, locale) : label}
        badgeLabel={badge} logoSize={20} showModelLogo={menuKey === 'models'} showDecoration={visible && showBrand} />
    </Link>;
  }

  return <div className="fly-panel" data-fly={menuKey}>
    {allLinkFirst && allLink}
    <div className="fly-columns">
      {columns.map(({ title, items }, index) => items.length ? (
        <div className="fly-list" key={title} data-column={index}>
          <p className="fly-title">{title}</p>
          {items.map(entryLink)}
        </div>
      ) : null)}
      <div className="fly-highlight">
        <Link className="fly-feature" href={localizedFragment(feature.href)} prefetch={false} onClick={onClose}>
          {visible && <FeatureArt feature={feature} />}
          <span className="fly-copy"><span>{feature.caption}</span><strong>{feature.label}{arrow}</strong></span>
        </Link>
        {install && <a className="fly-install" href={install.href} target="_blank" rel="noopener noreferrer"
          onClick={onClose}>{install.label}{arrow}</a>}
      </div>
    </div>
    {(!allLinkFirst || shortcuts.length > 0) && (
      <div className="fly-foot">{!allLinkFirst && allLink}{shortcuts.map(entryLink)}</div>
    )}
  </div>;
}
