'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { Menu, Search, Star } from 'lucide-react';
import { findAdminNavMatch, canPinAdminTool, type AdminNavGroup } from '@/lib/admin/navigation';
import { toggleAdminPin, useAdminPreferences } from './admin-preferences.client';

const HOME_TABS: Record<string, string> = {
  mcp: 'Activité MCP', transactions: 'Mouvements', editorial: 'Articles', engines: 'Activité',
  legal: 'Documents', 'audit-log': 'Journal', pricing: 'Modèles',
};

export function AdminTopbar({ navGroups, onMenuOpen, onSearch }: {
  navGroups: AdminNavGroup[]; onMenuOpen: () => void; onSearch: () => void;
}) {
  const match = findAdminNavMatch(usePathname(), navGroups);
  const { pinned } = useAdminPreferences();
  const current = match?.item;
  const owner = current?.parent ?? current?.id;
  const tabs = match?.group.items.filter(item => !item.download && (item.id !== 'studio' || current?.id === 'studio') && (item.id === owner || item.parent === owner)) ?? [];
  const strip = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = strip.current;
    const tab = nav?.querySelector('[aria-current=page]');
    if (!nav || !tab || nav.scrollWidth <= nav.clientWidth) return;
    const item = tab.getBoundingClientRect();
    const box = nav.getBoundingClientRect();
    if (item.left < box.left || item.right > box.right) nav.scrollLeft += item.left - box.left + (item.width - box.width) / 2;
  }, [current?.id]);
  const favorite = Boolean(current && pinned.includes(current.id));
  const allowPin = current && canPinAdminTool(current);
  return <>
    <header className="ad-mobile">
      <button type="button" aria-label="Ouvrir la navigation" onClick={onMenuOpen}><Menu size={21}/></button>
      <Link href="/admin" prefetch={false}>MaxVideoAI</Link>
      <button type="button" aria-label="Rechercher dans l’admin" onClick={onSearch}><Search size={18}/></button>
    </header>
    {tabs.length > 1 && current?.id !== 'hub-health' && current?.id !== 'transactions' ? <div className="ad-subhead">
      <nav ref={strip} className="ad-subnav" aria-label="Pages associées">
        {tabs.map(item => <Link key={item.id} href={item.href} prefetch={false} aria-current={current?.id === item.id ? 'page' : undefined}>
          {HOME_TABS[item.id] ?? item.label}
        </Link>)}
      </nav>
      {allowPin ? <button type="button" aria-pressed={favorite} title={favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
        aria-label={favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
        onClick={() => toggleAdminPin(current.id)}>
        <Star size={16} fill={favorite ? 'currentColor' : 'none'}/>
      </button> : null}
    </div> : null}
  </>;
}
