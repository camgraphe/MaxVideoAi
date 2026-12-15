'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Contrast, Moon, PanelLeftClose, PanelLeftOpen, Search, Sun, X } from 'lucide-react';
import { ADMIN_ARCHIVE, findAdminNavMatch, type AdminNavGroup, type AdminNavItem } from '@/lib/admin/navigation';
import { useAccessibleModal } from '@/components/ui/useAccessibleModal';
import { AdminToolIcon } from './AdminToolIcon';
import { updateAdminPreferences, useAdminPreferences } from './admin-preferences.client';

type SidebarNavProps = {
  groups: AdminNavGroup[];
  mobileOpen: boolean;
  onMobileClose: () => void;
  onSearch: () => void;
};

const themes = [
  { id: 'contrast', label: 'Contraste', Icon: Contrast },
  { id: 'light', label: 'Clair', Icon: Sun },
  { id: 'dark', label: 'Nuit', Icon: Moon },
] as const;

export function SidebarNav({ groups, mobileOpen, onMobileClose, onSearch }: SidebarNavProps) {
  const { theme, collapsed, pinned } = useAdminPreferences();
  const { dialogRef, onDialogKeyDown } = useAccessibleModal<HTMLElement>({ onClose: onMobileClose, enabled: mobileOpen });
  const match = findAdminNavMatch(usePathname(), groups);
  const available = [...groups.flatMap(group => group.items), ADMIN_ARCHIVE];
  const favorites = available.filter(item => pinned.includes(item.id));
  const owner = match?.item.parent ?? match?.item.id;
  const active = pinned.includes(match?.item.id ?? '') ? match?.item.id : match?.group.secondary || !owner ? 'settings' : owner;
  const render = (item: AdminNavItem) => (
    <Link key={item.id} href={item.href} title={item.label} aria-label={item.label}
      prefetch={false} onClick={onMobileClose} aria-current={active === item.id ? 'page' : undefined}>
      <AdminToolIcon name={item.icon}/><span>{item.label}</span>
    </Link>
  );

  return <>
    {mobileOpen ? <button className="ad-backdrop" tabIndex={-1} aria-label="Fermer le menu" onClick={onMobileClose}/> : null}
    <aside ref={dialogRef} aria-label="Navigation admin" className="ad-rail" data-open={mobileOpen || undefined}
      role={mobileOpen ? 'dialog' : undefined} aria-modal={mobileOpen || undefined}
      onKeyDown={mobileOpen ? onDialogKeyDown : undefined}>
      <div className="ad-brand">
        <Link prefetch={false} href="/admin" onClick={onMobileClose} aria-label="MaxVideoAI · Administration">
          <Image unoptimized src="/assets/branding/logo-mark.svg" width={26} height={26} alt=""/><span>MaxVideoAI</span>
        </Link>
        <button type="button" className="ad-collapse" onClick={() => updateAdminPreferences({ collapsed: !collapsed })}
          title={collapsed ? 'Déplier le menu' : 'Réduire le menu'} aria-label={collapsed ? 'Déplier le menu' : 'Réduire le menu'}>
          {collapsed ? <PanelLeftOpen size={16}/> : <PanelLeftClose size={16}/>}
        </button>
        <button className="ad-dismiss" type="button" data-modal-initial-focus="true" onClick={onMobileClose} aria-label="Fermer la navigation"><X size={20}/></button>
      </div>
      <button type="button" className="ad-open-search" aria-label="Rechercher dans l’admin" title="Rechercher (⌘ K)" onClick={onSearch}>
        <Search size={15}/><span>Rechercher</span><kbd>⌘ K</kbd>
      </button>
      <nav className="ad-navigation" aria-label="Espaces de travail">
        {groups.filter(group => !group.secondary).map(group => <section key={group.id}>
          <h2>{group.label}</h2>
          {group.items.filter(item => !item.parent).map(render)}
        </section>)}
        {favorites.length ? <section><h2>Favoris</h2>{favorites.map(render)}</section> : null}
        <section className="ad-tools-link">{render(available.find(item => item.id === 'settings')!)}</section>
      </nav>
      <div className="ad-rail-foot">
        <div className="ad-themes" role="group" aria-label="Apparence de l’admin">
          {themes.map(({ id, label, Icon }) => <button key={id} type="button" title={label} aria-label={label} aria-pressed={id === theme}
            onClick={() => updateAdminPreferences({ theme: id })}>
            <Icon size={14}/>{id === theme ? <span>{label}</span> : null}
          </button>)}
        </div>
        <a href="/" className="ad-visit" target="_blank" rel="noreferrer" aria-label="Ouvrir MaxVideoAI" title="Ouvrir le site">
          <ArrowUpRight size={16}/><span>Voir le site</span>
        </a>
      </div>
    </aside>
  </>;
}
