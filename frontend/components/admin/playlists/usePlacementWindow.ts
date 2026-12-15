'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { SELECTION_WINDOW } from '@/lib/admin/playlist-order';
import type { CurationItem } from '@/lib/admin/playlist-curation';

type Request = (init?: RequestInit, suffix?: string) => Promise<{ items: CurationItem[]; ids: string[]; total: number }>;

/** Search the whole draft by ID, including windows that haven't loaded any posters yet. */
export function usePlacementWindow(
  tailIds: string[], candidates: CurationItem[], request: Request,
  rememberItems: (items: CurationItem[]) => void,
) {
  const [selectedPage, setSelectedPage] = useState(0);
  const [windowBusy, setWindowBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<Set<string> | null>(null);
  const [searchError, setSearchError] = useState('');
  const [windowError, setWindowError] = useState('');
  const [retry, setRetry] = useState(0);
  const filter = query.trim();
  const byId = useMemo(() => new Map(candidates.map(item => [item.id, item])), [candidates]);
  const filtered = filter ? tailIds.filter(id => matches?.has(id)) : tailIds;
  const pages = Math.max(1, Math.ceil(filtered.length / SELECTION_WINDOW));
  const page = Math.min(selectedPage, pages - 1);
  const windowIds = filtered.slice(page * SELECTION_WINDOW, (page + 1) * SELECTION_WINDOW);
  const missingKey = JSON.stringify(windowIds.filter(id => !byId.has(id)));

  const resetWindow = useCallback(() => {
    setQuery('');
    setMatches(null);
    setSearchError('');
    setSelectedPage(0);
  }, []);

  function search(next: string) {
    setQuery(next);
    if (next.trim() !== filter) {
      setMatches(null);
      setSearchError('');
      setSelectedPage(0);
    }
  }

  useEffect(() => {
    if (!filter) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(async () => {
      const result = new Set<string>();
      try {
        for (let offset = 0; !signal.aborted; offset += 500) {
          const params = new URLSearchParams({ idsOnly: 'true', q: filter, limit: '500', offset: String(offset) });
          const data = await request({ signal }, `/candidates?${params}`);
          data.ids.forEach(id => result.add(id));
          if (!data.ids.length || offset + data.ids.length >= data.total) break;
        }
        if (!signal.aborted) setMatches(result);
      } catch {
        if (!signal.aborted) setSearchError('Recherche indisponible. Réessaie dans un instant.');
      }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [request, filter, retry]);

  useEffect(() => {
    setWindowError('');
    const ids = JSON.parse(missingKey) as string[];
    if (!ids.length) { setWindowBusy(false); return; }
    const controller = new AbortController();
    const { signal } = controller;
    const params = new URLSearchParams();
    ids.forEach(id => params.append('ids', id));
    setWindowBusy(true);
    void request({ signal }, `/candidates?${params}`).then(data => {
      if (signal.aborted) return;
      if (data.items.length) rememberItems(data.items);
      if (data.items.length < ids.length) setWindowError('Certains aperçus sont indisponibles. L’ordre complet est conservé.');
    }).catch(() => {
      if (!signal.aborted) setWindowError('Impossible de charger les aperçus de cette page.');
    }).finally(() => { if (!signal.aborted) setWindowBusy(false); });
    return () => controller.abort();
  }, [missingKey, request, rememberItems, retry]);

  return {
    query, search, byId, filtered, pages, windowIds, selectedPage: page, setSelectedPage,
    windowError: searchError || windowError, windowBusy: windowBusy || Boolean(filter && !matches && !searchError),
    retryWindow() { setSearchError(''); setRetry(n => n + 1); },
    resetWindow,
  };
}
