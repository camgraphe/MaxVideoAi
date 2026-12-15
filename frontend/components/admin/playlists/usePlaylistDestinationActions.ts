'use client';

import { useCallback, type MutableRefObject, type Dispatch, type SetStateAction } from 'react';
import { useAdminRouteGuard } from '../useAdminRouteGuard';
import { authFetch } from '@/lib/authFetch';
import type { PlaylistDestination, PlaylistSummary, PlaylistItemRecord } from './playlist-types';

export async function fetchLegacyCollection(playlistId: string) {
  const response = await authFetch(`/api/admin/playlists/${encodeURIComponent(playlistId)}`);
  if (!response.ok) throw new Error(`Chargement impossible (${response.status})`);
  const data = await response.json().catch(() => null);
  if (!data?.ok || !Array.isArray(data.items)) {
    throw new Error(data?.error ?? 'Impossible de charger les vidéos de la collection');
  }
  return { playlist: data.playlist as PlaylistSummary | undefined, items: data.items as PlaylistItemRecord[] };
}

type Args = {
  busy: MutableRefObject<boolean>;
  curationState: { dirty: boolean; busy: boolean };
  destinations: PlaylistDestination[];
  isItemsDirty: boolean;
  metadataDirty: boolean;
  refreshPlaylistItems: (playlistId: string) => Promise<void>;
  runAction: (action: () => Promise<void>) => void;
  setDestinations: Dispatch<SetStateAction<PlaylistDestination[]>>;
  setSelectedDestinationId: Dispatch<SetStateAction<string | null>>;
  setError: Dispatch<SetStateAction<string | null>>;
  setFeedback: Dispatch<SetStateAction<string | null>>;
};

export function usePlaylistDestinationActions({ busy, curationState, destinations, isItemsDirty, metadataDirty,
  refreshPlaylistItems, runAction, setDestinations, setSelectedDestinationId, setError, setFeedback }: Args) {
  const guardRoute = useAdminRouteGuard();
  const refreshProjection = useCallback(async () => {
    try {
      const response = await authFetch('/api/admin/playlists');
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok || !Array.isArray(data.destinations)) throw new Error('Liste des pages indisponible');
      setDestinations(data.destinations as PlaylistDestination[]);
    } catch (error) {
      setError(`Contenu enregistré. Échec de la mise à jour des compteurs. ${error instanceof Error ? error.message : 'Erreur inconnue'}`);
    }
  }, [setDestinations, setError]);

  const handleSelectPlaylist = useCallback((playlistId: string, destinationId?: string) => {
    if (busy.current || curationState.busy) return;
    if ((isItemsDirty || curationState.dirty || metadataDirty) && !window.confirm('Abandonner les modifications en cours et changer de page ?')) return;
    setFeedback(null);
    setError(null);
    const stillHere = guardRoute();
    runAction(async () => {
      try {
        await refreshPlaylistItems(playlistId);
        if (stillHere() && window.location.pathname === '/admin/playlists') {
          const url = new URL(window.location.href);
          url.searchParams.set('playlistId', playlistId);
          url.searchParams.delete('add');
          url.searchParams.delete('videoId');
          window.history.replaceState(null, '', url.pathname + url.search + url.hash);
        }
        setSelectedDestinationId(destinationId ?? destinations.find(entry => entry.playlistId === playlistId)?.id ?? null);
      } catch (error) {
        console.error('[PlaylistsManager] load items failed', error);
        setError(error instanceof Error ? error.message : 'Impossible de charger les vidéos de la collection');
      }
    });
  }, [guardRoute, busy, curationState, destinations, isItemsDirty, metadataDirty, refreshPlaylistItems, runAction,
    setError, setFeedback, setSelectedDestinationId]);

  const handleSelectDestination = useCallback((destinationId: string) => {
    const destination = destinations.find(entry => entry.id === destinationId);
    if (destination?.playlistId && destination.editable) handleSelectPlaylist(destination.playlistId, destinationId);
  }, [destinations, handleSelectPlaylist]);

  return { handleSelectPlaylist, handleSelectDestination, refreshProjection };
}
