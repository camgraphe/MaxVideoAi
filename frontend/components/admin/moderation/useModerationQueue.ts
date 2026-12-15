'use client';

import { useEffect, useRef, useState } from 'react';
import { useAdminRouteGuard } from '../useAdminRouteGuard';
import { authFetch } from '@/lib/authFetch';
import { moderationTabTitle, type ModerationFilters } from '@/lib/admin/moderation-filters';
import type { ModerationBucket, ModerationSurface, ModerationVideo } from './moderation-types';
import { useModerationPlaylists } from './useModerationPlaylists';

export type ModerationReadOptions = {
  append?: boolean;
  surface?: ModerationSurface;
  filters?: ModerationFilters;
  jobId?: string;
};

type Input = {
  bucket: ModerationBucket;
  surface: ModerationSurface;
  items: ModerationVideo[];
  cursor: string | null;
  filters?: ModerationFilters;
  initialError?: string | null;
};

function searchParams(bucket: ModerationBucket, surface: ModerationSurface, filters: ModerationFilters) {
  const params = new URLSearchParams({ surface, bucket });
  if (filters.days) params.set('days', String(filters.days));
  if (filters.engineId) params.set('engineId', filters.engineId);
  if (filters.queryText) params.set('q', filters.queryText);
  return params;
}

export function useModerationQueue(initial: Input) {
  const guardRoute = useAdminRouteGuard();
  const [items, setItems] = useState(initial.items);
  const [bucket, setBucket] = useState(initial.bucket);
  const [surface, setSurface] = useState(initial.surface);
  const [filters, setFilters] = useState(initial.filters ?? { engineId: '', days: 0, queryText: '' });
  const [nextCursor, setNextCursor] = useState(initial.cursor);
  const [error, setError] = useState(initial.initialError ?? null);
  const [loading, setLoading] = useState<'append' | 'replace' | 'refresh' | null>(null);
  const assignments = useModerationPlaylists(initial.items, surface);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  const load = async (target: ModerationBucket, options?: ModerationReadOptions) => {
    const { append, surface: type = surface, jobId } = options ?? {};
    if (append && (!nextCursor || pending.current)) return;
    pending.current?.abort();
    pending.current = new AbortController();
    const { signal } = pending.current;
    const stillHere = guardRoute();
    const search = options?.filters ?? (type === surface ? filters : { ...filters, engineId: '', queryText: '' });
    const params = searchParams(target, type, search);
    const href = `/admin/moderation?${params}`;
    params.set('limit', jobId ? '1' : append ? '50' : '30');
    if (jobId) params.set('jobId', jobId);
    if (append && nextCursor) params.set('cursor', nextCursor);
    setLoading(jobId ? 'refresh' : append ? 'append' : 'replace');
    setError(null);
    try {
      const response = await authFetch(`/api/admin/videos/pending?${params}`, { cache: 'no-store', signal });
      const json = await response.json().catch(() => null);
      if (signal.aborted || !stillHere()) return;
      if (!response.ok || !json?.ok || !Array.isArray(json?.videos)) {
        throw new Error(json?.error ?? 'Impossible de charger la sélection.');
      }
      const incoming: ModerationVideo[] = json.videos;
      if (jobId) {
        const updated = incoming.find(item => item.id === jobId);
        if (!updated) throw new Error('Cette création ne fait plus partie de la sélection. Actualise la liste.');
        setItems(current => current.map(item => item.id === jobId ? updated : item));
        assignments.appendPlaylistAssignments([updated]);
        return;
      }
      if (append) {
        setItems(current => {
          const seen = new Set(current.map(item => item.id));
          const merged = [...current];
          for (const item of incoming) {
            if (!seen.has(item.id)) { seen.add(item.id); merged.push(item); }
          }
          return merged;
        });
        assignments.appendPlaylistAssignments(incoming);
      } else {
        setBucket(target);
        setSurface(type);
        setFilters(search);
        setItems(incoming);
        assignments.replacePlaylistAssignments(incoming);
        assignments.clearPlaylistStatus();
        window.history.replaceState(null, '', href);
        document.title = moderationTabTitle(type);
      }
      setNextCursor(typeof json.nextCursor === 'string' ? json.nextCursor : null);
    } catch (reason) {
      if (!signal.aborted && stillHere()) setError(reason instanceof Error ? reason.message : 'Lecture impossible.');
    } finally {
      if (!signal.aborted) { pending.current = null; setLoading(null); }
    }
  };

  return { items, setItems, assignments, bucket, surface, filters, nextCursor, loading, error, setError, load };
}
