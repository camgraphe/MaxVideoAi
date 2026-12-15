import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { authFetch } from '@/lib/authFetch';
import type { PlaylistDestination } from '@/server/playlists/types';
import type { ModerationSurface, ModerationVideo, PlaylistOption, PlaylistTag } from '@/components/admin/moderation/moderation-types';
import { ModerationPlaylistControls } from './ModerationPlaylistControls';

type PlaylistStatus = Record<string, { loading: boolean; message: string | null; error: string | null }>;

function buildPlaylistAssignments(videos: ModerationVideo[]): Record<string, PlaylistTag[]> {
  return videos.reduce<Record<string, PlaylistTag[]>>((acc, video) => {
    acc[video.id] = video.assignedPlaylists ?? [];
    return acc;
  }, {});
}

export function useModerationPlaylists(videos: ModerationVideo[], surface: ModerationSurface) {
  const [requested, setRequested] = useState(0);
  const initialPlaylistAssignments = useMemo(() => buildPlaylistAssignments(videos), [videos]);
  const [playlists, setPlaylists] = useState<PlaylistOption[]>([]);
  const [playlistsLoading, setPlaylistsLoading] = useState(true);
  const [playlistFetchError, setPlaylistFetchError] = useState<string | null>(null);
  const requestPlaylists = useCallback(() => {
    setRequested(attempt => !attempt || playlistFetchError ? attempt + 1 : attempt);
  }, [playlistFetchError]);
  const [playlistAssignments, setPlaylistAssignments] = useState<Record<string, PlaylistTag[]>>(initialPlaylistAssignments);
  const [playlistStatus, setPlaylistStatus] = useState<PlaylistStatus>({});
  const playlistAssignmentsRef = useRef<Record<string, PlaylistTag[]>>({});

  useEffect(() => {
    playlistAssignmentsRef.current = playlistAssignments;
  }, [playlistAssignments]);

  const orderedPlaylists = useMemo(() => {
    return playlists.filter(item => item.surface === surface).sort((a, b) => {
      const aTarget = Boolean(a.usageTargets?.length);
      const bTarget = Boolean(b.usageTargets?.length);
      if (aTarget && !bTarget) return -1;
      if (bTarget && !aTarget) return 1;
      return a.name.localeCompare(b.name);
    });
  }, [playlists, surface]);

  const getPlaylistName = useCallback(
    (playlistId: string) => orderedPlaylists.find((playlist) => playlist.id === playlistId)?.name ?? 'la sélection',
    [orderedPlaylists]
  );

  const updateStatusMessage = useCallback((videoId: string, patch: Partial<{ loading: boolean; message: string | null; error: string | null }>) => {
    setPlaylistStatus((prev) => ({
      ...prev,
      [videoId]: {
        loading: patch.loading ?? prev[videoId]?.loading ?? false,
        message: patch.message ?? (patch.message === null ? null : prev[videoId]?.message ?? null),
        error: patch.error ?? (patch.error === null ? null : prev[videoId]?.error ?? null),
      },
    }));
  }, []);

  const scheduleStatusClear = useCallback((videoId: string, field: 'message' | 'error', value: string, delay = 2500) => {
    window.setTimeout(() => {
      setPlaylistStatus((prev) => {
        const current = prev[videoId];
        if (!current) return prev;
        if (current[field] !== value) return prev;
        return {
          ...prev,
          [videoId]: {
            ...current,
            [field]: null,
          },
        };
      });
    }, delay);
  }, []);

  useEffect(() => {
    if (!requested) return;
    let cancelled = false;

    async function loadPlaylists() {
      setPlaylistsLoading(true);
      setPlaylistFetchError(null);
      try {
        const response = await authFetch('/api/admin/playlists?view=targets', { cache: 'no-store' });
        const json = await response.json().catch(() => null);
        if (!response.ok || !json?.ok || !Array.isArray(json.destinations)) {
          throw new Error(json?.error ?? `Impossible de charger les pages (${response.status})`);
        }
        if (cancelled) return;
        const labels = {
          examples: 'Galerie principale', starter: 'Découverte vidéo', image: 'Découverte image', audio: 'Découverte audio',
        };
        setPlaylists((json.destinations as PlaylistDestination[]).flatMap(page => {
          if (!page.playlistId || !page.editable) return [];
          const kind = page.kind;
          return [{
            id: page.playlistId,
            name: kind === 'examples' || kind === 'starter' || kind === 'image' || kind === 'audio' ? labels[kind] : page.label,
            slug: page.slug, path: page.path, supportsCuration: page.supportsCuration,
            surface: kind === 'image' || kind === 'audio' ? kind : 'video',
            usageTargets: page.path ? [page.path] : [],
          }];
        }));
      } catch (playlistError) {
        if (!cancelled) {
          setPlaylistFetchError(playlistError instanceof Error ? playlistError.message : 'Impossible de charger les pages');
        }
      } finally {
        if (!cancelled) {
          setPlaylistsLoading(false);
        }
      }
    }

    void loadPlaylists();
    return () => {
      cancelled = true;
    };
  }, [requested]);

  const appendPlaylistAssignments = useCallback((incoming: ModerationVideo[]) => {
    setPlaylistAssignments((current) => {
      const nextAssignments = { ...current };
      incoming.forEach((item) => {
        nextAssignments[item.id] = item.assignedPlaylists ?? [];
      });
      return nextAssignments;
    });
  }, []);

  const replacePlaylistAssignments = useCallback((incoming: ModerationVideo[]) => {
    setPlaylistAssignments(buildPlaylistAssignments(incoming));
  }, []);

  const clearPlaylistStatus = useCallback(() => {
    setPlaylistStatus({});
  }, []);

  const handleAssignToPlaylist = useCallback(
    async (video: ModerationVideo, playlistId: string, placement: 'first' | 'last') => {
      if (!playlistId || !video.isPublishedOnSite) return;
      const existing = playlistAssignmentsRef.current[video.id] ?? [];
      if (existing.some((entry) => entry.id === playlistId)) {
        const playlistName = getPlaylistName(playlistId);
        updateStatusMessage(video.id, { loading: false, message: `Déjà dans ${playlistName}`, error: null });
        scheduleStatusClear(video.id, 'message', `Déjà dans ${playlistName}`, 2000);
        return;
      }

      const playlistName = getPlaylistName(playlistId);
      updateStatusMessage(video.id, { loading: true, message: null, error: null });
      try {
        const response = await authFetch(`/api/admin/playlists/${playlistId}/items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ videoId: video.id, placement }),
        });
        const json = await response.json().catch(() => null);
        if (!response.ok || !json?.ok) {
          throw new Error(json?.error ?? 'Impossible d’ajouter le média');
        }
        setPlaylistAssignments((prev) => {
          const current = prev[video.id] ?? [];
          if (current.some((entry) => entry.id === playlistId)) {
            return prev;
          }
          return {
            ...prev,
            [video.id]: [...current, { id: playlistId, name: playlistName }],
          };
        });
        const successMessage = json.added === false ? `Déjà dans ${playlistName}`
          : `Ajouté ${placement === 'first' ? 'au début' : 'à la fin'} de ${playlistName}`;
        updateStatusMessage(video.id, { loading: false, message: successMessage, error: null });
        scheduleStatusClear(video.id, 'message', successMessage);
      } catch (assignError) {
        updateStatusMessage(video.id, {
          loading: false,
          error: assignError instanceof Error ? assignError.message : 'Impossible d’ajouter le média',
        });
        if (assignError instanceof Error) {
          scheduleStatusClear(video.id, 'error', assignError.message, 3500);
        }
      }
    },
    [getPlaylistName, scheduleStatusClear, updateStatusMessage]
  );

  const handleRemoveFromPlaylist = useCallback(
    async (video: ModerationVideo, playlistId: string) => {
      const playlistName = getPlaylistName(playlistId);
      updateStatusMessage(video.id, { loading: true, error: null, message: null });
      try {
        const url = `/api/admin/playlists/${playlistId}/items?videoId=${encodeURIComponent(video.id)}`;
        const response = await authFetch(url, { method: 'DELETE' });
        const json = await response.json().catch(() => null);
        if (!response.ok || !json?.ok) {
          throw new Error(json?.error ?? 'Impossible de retirer le média');
        }
        setPlaylistAssignments((prev) => {
          const current = prev[video.id] ?? [];
          const filtered = current.filter((entry) => entry.id !== playlistId);
          if (!filtered.length) {
            const nextAssignments = { ...prev };
            delete nextAssignments[video.id];
            return nextAssignments;
          }
          return {
            ...prev,
            [video.id]: filtered,
          };
        });
        updateStatusMessage(video.id, { loading: false, message: `Retiré de ${playlistName}`, error: null });
        scheduleStatusClear(video.id, 'message', `Retiré de ${playlistName}`);
      } catch (removeError) {
        updateStatusMessage(video.id, {
          loading: false,
          error: removeError instanceof Error ? removeError.message : 'Impossible de retirer le média',
        });
        if (removeError instanceof Error) {
          scheduleStatusClear(video.id, 'error', removeError.message, 3500);
        }
      }
    },
    [getPlaylistName, scheduleStatusClear, updateStatusMessage]
  );

  const renderPlaylistControls = useCallback(
    (video: ModerationVideo, options?: { compact?: boolean; emphasizeAssigned?: boolean; enabled?: boolean }) => {
      const compact = options?.compact ?? false;
      const emphasizeAssigned = options?.emphasizeAssigned ?? false;
      const enabled = options?.enabled ?? true;
      const assignedPlaylists = playlistAssignments[video.id] ?? [];
      const playlistState = playlistStatus[video.id];

      return (
        <ModerationPlaylistControls
          assignedPlaylists={assignedPlaylists}
          compact={compact}
          emphasizeAssigned={emphasizeAssigned}
          enabled={enabled}
          isLoadingPlaylists={playlistsLoading}
          starter={surface === 'image' || surface === 'audio' ? surface : undefined}
          fetchError={playlistFetchError}
          onRetry={requestPlaylists}
          onAssign={(targetVideo, playlistId, placement) => void handleAssignToPlaylist(targetVideo, playlistId, placement)}
          onRemove={(targetVideo, playlistId) => void handleRemoveFromPlaylist(targetVideo, playlistId)}
          orderedPlaylists={orderedPlaylists}
          playlistState={playlistState}
          video={video}
        />
      );
    },
    [handleAssignToPlaylist, handleRemoveFromPlaylist, orderedPlaylists, playlistAssignments, playlistStatus, playlistsLoading, playlistFetchError, requestPlaylists, surface]
  );

  return {
    requestPlaylists,
    appendPlaylistAssignments,
    clearPlaylistStatus,
    playlistAssignments,
    renderPlaylistControls,
    replacePlaylistAssignments,
  };
}
