import { useCallback, type Dispatch, type SetStateAction } from 'react';
import { authFetch } from '@/lib/authFetch';
import type { PlaylistSummary } from './playlist-types';

type HelperActionOptions = {
  feedback: string;
  logLabel: string;
  payload: Record<string, unknown>;
  preferredId?: (json: Record<string, unknown>) => string | null;
};

export function usePlaylistHelperActions({
  refreshPlaylistsState,
  selectedId,
  setError,
  setFeedback,
  runAction,
}: {
  refreshPlaylistsState: (preferredPlaylistId?: string | null) => Promise<unknown>;
  selectedId: string | null;
  setError: Dispatch<SetStateAction<string | null>>;
  setFeedback: Dispatch<SetStateAction<string | null>>;
  runAction: (action: () => void | Promise<void>) => void;
}) {
  const runHelperAction = useCallback(
    ({ feedback, logLabel, payload, preferredId }: HelperActionOptions) => {
      runAction(async () => {
        try {
          setFeedback(null);
          setError(null);
          const res = await authFetch('/api/admin/playlists/helpers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const json = (await res.json().catch(() => ({ ok: false }))) as Record<string, unknown>;
          if (!res.ok || json.ok !== true) {
            throw new Error(typeof json.error === 'string' ? json.error : `Impossible de modifier la sélection (${res.status})`);
          }
          await refreshPlaylistsState(preferredId?.(json) ?? selectedId);
          setFeedback(feedback);
        } catch (helperError) {
          console.error(`[PlaylistsManager] ${logLabel} failed`, helperError);
          setError(helperError instanceof Error ? helperError.message : 'Impossible de modifier la sélection.');
        }
      });
    },
    [refreshPlaylistsState, selectedId, setError, setFeedback, runAction]
  );

  const getCreatedPlaylistId = useCallback(
    (json: Record<string, unknown>, key: 'familyId' | 'modelSlug', value?: string | null) => {
      if (!value || !Array.isArray(json.playlists)) return null;
      return (
        (json.playlists as PlaylistSummary[]).find((playlist) => {
          if (key === 'familyId') return playlist.familyId === value;
          return playlist.modelSlug === value;
        })?.id ?? null
      );
    },
    []
  );

  return {
    handleCreateMissingFamilyPlaylists: (preferredFamilyId?: string | null) =>
      runHelperAction({
        feedback: 'Sélections des familles synchronisées.',
        logLabel: 'create missing family playlists',
        payload: { action: 'create-missing-family-playlists' },
        preferredId: (json) => getCreatedPlaylistId(json, 'familyId', preferredFamilyId),
      }),
    handleCreateMissingModelPlaylists: (preferredModelSlug?: string | null) =>
      runHelperAction({
        feedback: 'Collections créées. Les exemples actuels restent visibles jusqu’à l’enregistrement d’une nouvelle sélection.',
        logLabel: 'create missing model playlists',
        payload: { action: 'create-missing-model-playlists' },
        preferredId: (json) => getCreatedPlaylistId(json, 'modelSlug', preferredModelSlug),
      }),
    handleSeedAllFamilyPlaylists: () =>
      runHelperAction({
        feedback: 'Ordre public repris pour toutes les familles.',
        logLabel: 'seed all family playlists',
        payload: { action: 'seed-all-family-playlists' },
      }),
    handleSeedAllModelPlaylists: () =>
      runHelperAction({
        feedback: 'Ordre public repris pour tous les modèles.',
        logLabel: 'seed all model playlists',
        payload: { action: 'seed-all-model-playlists' },
      }),
    handleSeedFamilyPlaylist: (familyId: string) =>
      runHelperAction({
        feedback: `Ordre public repris pour la famille ${familyId}`,
        logLabel: 'seed family playlist',
        payload: { action: 'seed-family-playlist', familyId },
        preferredId: (json) => (json.result as { playlist?: { id?: string } } | undefined)?.playlist?.id ?? null,
      }),
    handleSeedModelPlaylist: (modelSlug: string) =>
      runHelperAction({
        feedback: `Ordre public repris pour le modèle ${modelSlug}`,
        logLabel: 'seed model playlist',
        payload: { action: 'seed-model-playlist', modelSlug },
        preferredId: (json) => (json.result as { playlist?: { id?: string } } | undefined)?.playlist?.id ?? null,
      }),
  };
}
