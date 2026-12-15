'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import type { AdminNavGroup } from '@/lib/admin/navigation';
import { SidebarNav } from '@/components/admin/SidebarNav';
import { AdminTopbar } from '@/components/admin/AdminTopbar';
import { AdminFrame } from '@/components/admin-system/shell/AdminFrame';
import { AdminCommandPalette } from './AdminCommandPalette';
import { useAdminPreferences } from './admin-preferences.client';

type AdminShellProps = { navGroups: AdminNavGroup[]; children: ReactNode };

export function AdminShell({ navGroups, children }: AdminShellProps) {
  const [panel, setPanel] = useState<'navigation' | 'search' | null>(null);
  const pathname = usePathname();
  const preferences = useAdminPreferences();
  const close = () => setPanel(null);
  const search = () => setPanel('search');

  useEffect(() => { setPanel(null); }, [pathname]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k' || event.defaultPrevented) return;
      if (panel === null && document.querySelector('[aria-modal="true"]')) return;
      event.preventDefault();
      setPanel(previous => previous === 'search' ? null : 'search');
    };
    const screen = window.matchMedia('(min-width: 900px)');
    const desktop = () => { if (screen.matches) setPanel(value => value === 'navigation' ? null : value); };
    screen.addEventListener('change', desktop);
    document.addEventListener('keydown', shortcut);
    return () => {
      screen.removeEventListener('change', desktop);
      document.removeEventListener('keydown', shortcut);
    };
  }, [panel]);
  return <AdminFrame
    theme={preferences.theme} collapsed={preferences.collapsed} density={preferences.density}
    sidebar={<SidebarNav groups={navGroups} mobileOpen={panel === 'navigation'} onMobileClose={close} onSearch={search}/>}
    topbar={<AdminTopbar navGroups={navGroups} onMenuOpen={() => setPanel('navigation')} onSearch={search}/>}
    overlay={panel === 'search' ? <AdminCommandPalette navGroups={navGroups} onClose={close}/> : null}>
    {children}
  </AdminFrame>;
}
