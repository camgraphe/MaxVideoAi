'use client';
import { useState, useCallback, type FormEvent } from 'react';
import { authFetch } from '@/lib/authFetch';
import type { PlaylistDestination, PlaylistSummary } from './playlist-types';

type Options = {
  runAction: (action: () => Promise<void>) => void;
  refreshPlaylistsState: (id: string) => Promise<unknown>;
  setFeedback: (message: string | null) => void;
  setError: (message: string | null) => void;
};

export function usePlaylistCreation({ runAction, refreshPlaylistsState, setFeedback, setError }: Options) {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createSlug, setCreateSlug] = useState('');
  const [createDescription, setCreateDescription] = useState('');

  const create = useCallback((name: string, slug: string, description: string | null, forPage: boolean) => {
    if (!name || !slug) return;
    runAction(async () => {
      setFeedback(null);
      setError(null);
      try {
        const res = await authFetch('/api/admin/playlists', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, slug, description }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.ok || !json.playlist?.id) {
          throw new Error(res.status === 409
            ? 'Cet identifiant existe déjà. Actualise la liste ou choisis un autre identifiant.'
            : json?.error ?? `Création impossible (${res.status})`);
        }
        const playlist = json.playlist as PlaylistSummary;
        if (!forPage) {
          setShowCreateForm(false);
          setCreateName('');
          setCreateSlug('');
          setCreateDescription('');
        }
        try {
          await refreshPlaylistsState(playlist.id);
        } catch {
          setError('La collection a été créée. Recharge la page pour l’ouvrir.');
          return;
        }
        const url = new URL(window.location.href);
        url.searchParams.set('playlistId', playlist.id);
        url.searchParams.delete('add');
        if (!forPage) url.searchParams.delete('videoId');
        window.history.replaceState(window.history.state, '', url.pathname + url.search);
        setFeedback(forPage
          ? 'Sélection créée. Vérifie l’aperçu puis enregistre ton ordre pour le rendre visible.'
          : 'Collection créée.');
      } catch (error) {
        setError(error instanceof Error ? error.message : 'Échec de la création de la collection.');
      }
    });
  }, [refreshPlaylistsState, runAction, setError, setFeedback]);

  const handleCreatePlaylist = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    create(createName.trim(), createSlug.trim(), createDescription.trim() || null, false);
  };
  const handleCreateDestination = (entry: PlaylistDestination) => {
    if (entry.status !== 'missing' || entry.playlistId || !['model', 'family'].includes(entry.kind)) return;
    const prefix = entry.kind === 'model' ? 'Model' : 'Family';
    create(`${prefix} · ${entry.label}`, entry.slug, entry.path, true);
  };

  return {
    showCreateForm, setShowCreateForm, createName, setCreateName, createSlug, setCreateSlug,
    createDescription, setCreateDescription, handleCreatePlaylist, handleCreateDestination,
  };
}
