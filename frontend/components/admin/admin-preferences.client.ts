'use client';

import { useSyncExternalStore } from 'react';
import { ADMIN_TOOLS, canPinAdminTool } from '@/lib/admin/navigation';

export type AdminTheme = 'contrast' | 'light' | 'dark';
export type RowDensity = 'dense' | 'compact' | 'relaxed';
type Preferences = {
  theme: AdminTheme;
  collapsed: boolean;
  density: RowDensity;
  pinned: string[];
};

const key = 'maxvideoai.admin.preferences.v1';
const defaults: Preferences = { theme: 'contrast', collapsed: false, density: 'compact', pinned: [] };
let current: Preferences | undefined;
const listeners = new Set<() => void>();

function read(): Preferences {
  if (current) return current;
  try {
    const data = JSON.parse(localStorage.getItem(key) || '{}');
    current = {
      theme: ['contrast', 'light', 'dark'].includes(data.theme) ? data.theme : defaults.theme,
      collapsed: data.collapsed === true,
      density: ['dense', 'compact', 'relaxed'].includes(data.density) ? data.density : defaults.density,
      pinned: ADMIN_TOOLS.filter(item => canPinAdminTool(item) && Array.isArray(data.pinned) && data.pinned.includes(item.id))
        .map(item => item.id),
    };
  } catch { current = defaults; }
  return current;
}
function storage(event: StorageEvent) {
  if (event.key === key || event.key === null) {
    current = undefined;
    listeners.forEach(notify => notify());
  }
}
function subscribe(notify: () => void) {
  if (!listeners.size) window.addEventListener('storage', storage);
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
    if (!listeners.size) window.removeEventListener('storage', storage);
  };
}
export function updateAdminPreferences(patch: Partial<Preferences>) {
  current = { ...read(), ...patch };
  // Only UI choices belong here. Never persist search terms, identities or server data.
  try { localStorage.setItem(key, JSON.stringify(current)); } catch { /* Memory still works. */ }
  listeners.forEach(notify => notify());
}
export function toggleAdminPin(id: string) {
  const { pinned } = read();
  if (!ADMIN_TOOLS.some(tool => tool.id === id && canPinAdminTool(tool))) return;
  updateAdminPreferences({ pinned: pinned.includes(id) ? pinned.filter(value => value !== id) : [...pinned, id] });
}
export function useAdminPreferences() {
  return useSyncExternalStore(subscribe, read, () => defaults);
}
