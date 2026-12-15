'use client';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { authFetch } from '@/lib/authFetch';
import {
  type CurationDraft,
  type CurationItem,
  type CurationPreview,
  type CurationSnapshot,
} from '@/lib/admin/playlist-curation';

import { editHistory, galleryTail, newHistory, sameDraft } from '@/lib/admin/playlist-order';
import { usePlacementWindow } from './usePlacementWindow';

type Loaded = {
  candidatePage?: {items: CurationItem[]; total: number; nextCursor: string | null};
  snapshot: CurationSnapshot;
  candidates: CurationItem[];
  selectedItems: CurationItem[];
  selectedTotal: number;
  initialIds: string[];
  removedCount?: number;
};
export function usePlacementEditor(
  playlistId: string,
  onStateChange?: (state: { dirty: boolean; busy: boolean }) => void,
  onSaved?: () => void | Promise<void>,
) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [{ draft, past, future }, dispatch] = useReducer(
    editHistory, { mode: 'manual', orderedIds: [], excludedIds: [] } as CurationDraft, newHistory,
  );
  const saved = useRef(draft);
  const [busy, setBusy] = useState(true);
  const running = useRef(false);
  const mounted = useRef(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [preview, setPreview] = useState<CurationPreview | null>(null);
  const dirty = !sameDraft(draft, saved.current);
  const url = `/api/admin/playlists/${playlistId}/curation`;
  const request = useCallback(
    async (init?: RequestInit, suffix = '') => {
      const response = await authFetch(url + suffix, init);
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok) throw new Error(payload?.error ?? 'Impossible de charger ou d’enregistrer cette page.');
      return payload;
    },
    [url],
  );
  const run = useCallback(async (action: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (error) {
      if (mounted.current) {
        setError(error instanceof Error ? error.message : 'Request failed');
        setPreview(null);
      }
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  }, []);
  const rememberItems = useCallback((items: CurationItem[]) => {
    setLoaded(current => current ? { ...current, candidates: [...new Map([...current.candidates, ...items].map(item => [item.id, item])).values()] } : current);
  }, []);
  const openingPreviewIds = draft.openingIds ?? (loaded?.snapshot.openingAvailable === false ? draft.orderedIds.slice(0, 4) : []);
  const tailIds = galleryTail(draft, openingPreviewIds);
  const { resetWindow, ...windowState } = usePlacementWindow(tailIds, loaded?.candidates ?? [], request, rememberItems);
  const reload = useCallback(
    () =>
      run(async () => {
        const data: Loaded = await request();
        const byId = new Map((data.selectedItems ?? []).map(item => [item.id, item]));
        if (data.snapshot.available && data.snapshot.supported) {
          const missingOpening = (data.snapshot.config?.openingIds ?? []).filter(id => !byId.has(id));
          if (missingOpening.length) {
            const params = new URLSearchParams();
            missingOpening.forEach(id => params.append('ids', id));
            const window = await request(undefined, `/candidates?${params}`);
            for (const item of window.items as CurationItem[]) byId.set(item.id, item);
          }
        }
        data.candidates = [...byId.values()];
        if (!mounted.current) return;
        const next: CurationDraft = {
          openingIds: data.snapshot.config?.openingIds ?? null,
          mode: data.snapshot.config?.mode ?? 'manual',
          orderedIds: data.initialIds,
          excludedIds: data.snapshot.config?.excludedIds ?? [],
        };
        saved.current = next;
        dispatch({ type: 'reset', draft: next });
        resetWindow();
        setLoaded(data);
        setPreview(null);
        setMessage(null);
      }),
    [request, run, resetWindow],
  );
  useEffect(() => {
    mounted.current = true;
    void reload();
    return () => {
      mounted.current = false;
    };
  }, [reload]);
  useEffect(() => {
    onStateChange?.({ dirty, busy });
  }, [dirty, busy, onStateChange]);
  useEffect(() => () => onStateChange?.({ dirty: false, busy: false }), [onStateChange]);
  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    const navigate = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!link || link.target === '_blank' || link.hasAttribute('download') || link.getAttribute('href')?.startsWith('#')) return;
      if (link.origin !== window.location.origin || link.href === window.location.href) return;
      if (!window.confirm('Quitter la galerie et abandonner les modifications non enregistrées ?')) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', guard);
    document.addEventListener('click', navigate, true);
    return () => {
      window.removeEventListener('beforeunload', guard);
      document.removeEventListener('click', navigate, true);
    };
  }, [dirty]);
  const change = (next: CurationDraft) => {
    if (running.current) return;
    dispatch({ type: 'edit', draft: next });
    setError(null);
    setPreview(null);
    setMessage(null);
  };
  const changeMode = (mode: CurationDraft['mode']) => {
    if (running.current || mode === draft.mode) return;
    if (mode === 'hybrid') { change({ ...draft, mode }); return; }
    return run(async () => {
      const eligible: string[] = [];
      for (let offset = 0; ; offset += 500) {
        const page: { ids: string[]; total: number } = await request(undefined, `/candidates?idsOnly=true&limit=500&offset=${offset}`);
        eligible.push(...page.ids);
        if (!page.ids.length || offset + page.ids.length >= page.total) break;
      }
      if (!mounted.current) return;
      const eligibleSet = new Set(eligible);
      const excluded = new Set(draft.excludedIds);
      const orderedIds = [...new Set([...(draft.openingIds ?? []), ...draft.orderedIds, ...eligible])]
        .filter(id => eligibleSet.has(id) && !excluded.has(id));
      dispatch({ type: 'edit', draft: { ...draft, mode, orderedIds } });
      setPreview(null);
      setMessage(null);
    });
  };
  const makePreview = () =>
    run(async () => {
      const data = await request({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ draft, revision: loaded?.snapshot.revision, previewScope: 'first-page' }),
      });
      if (mounted.current) setPreview(data.preview);
    });
  const save = () =>
    run(async () => {
      if (!preview || !loaded) return;
      const data = await request({
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          draft,
          revision: loaded.snapshot.revision,
          token: preview.token,
        }),
      });
      if (!mounted.current) return;
      saved.current = draft;
      dispatch({ type: 'reset', draft });
      setLoaded({
        ...loaded,
        snapshot: data.snapshot,
        initialIds: draft.orderedIds,
        removedCount: 0,
      });
      setPreview(null);
      setMessage('Sélection enregistrée.');
      void Promise.resolve().then(() => onSaved?.()).catch(error => console.error('[PlacementEditor] destination refresh failed', error));
    });
  return {
    ...windowState, tailIds, openingPreviewIds, rememberItems,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    travel(type: 'undo' | 'redo') {
      if (running.current || !(type === 'undo' ? past : future).length) return;
      dispatch({ type });
      setPreview(null);
      setMessage(null);
      setError(null);
    },
    loaded,
    draft,
    busy,
    error,
    message,
    preview,
    dirty,
    change,
    changeMode,
    makePreview,
    save,
    reload,
    cancel: () => {
      if (running.current) return;
      dispatch({ type: 'reset', draft: saved.current });
      resetWindow();
      setPreview(null);
      setError(null);
      setMessage(null);
    },
  };
}
