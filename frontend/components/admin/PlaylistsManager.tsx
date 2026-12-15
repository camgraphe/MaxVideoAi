'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { useGalleryModels } from './ModelOptions.client';
import { usePlaylistCreation } from './playlists/usePlaylistCreation';
import { usePlaylistAction } from '@/components/admin/playlists/usePlaylistAction';
import { movePlaylistItem } from '@/lib/admin/playlist-order';
import { authFetch } from '@/lib/authFetch';
import { PlaylistFeedbackBanners } from '@/components/admin/playlists/PlaylistFeedbackBanners';
import { PlaylistOrderDirtyBar } from '@/components/admin/playlists/PlaylistItemsSection';
import { PlaylistsManagerToolbar } from '@/components/admin/playlists/PlaylistsManagerToolbar';
import { PlaylistsManagerSelectionPanel } from '@/components/admin/playlists/PlaylistsManagerSelectionPanel';
import { PlaylistsSidebar } from '@/components/admin/playlists/PlaylistsSidebar';
import { chooseInitialDestination } from '@/components/admin/playlists/DestinationSwitcher';
import { DestinationPicker } from '@/components/admin/playlists/DestinationPicker';
import { usePlaylistHelperActions } from '@/components/admin/playlists/usePlaylistHelperActions';
import { usePlaylistDragReorder } from '@/components/admin/playlists/usePlaylistDragReorder';
import { fetchLegacyCollection, usePlaylistDestinationActions } from '@/components/admin/playlists/usePlaylistDestinationActions';
import {
  buildFamilyHelpers,
  buildModelHelpers,
  buildPlaylistUpdateFromItems,
  groupPlaylists,
  getPlaylistGroup,
  sortItemsForDisplay, serializePlaylistOrder,
  sortPlaylists,
} from '@/components/admin/playlists/playlist-helpers';
import type {
  EditablePlaylist,
  PlaylistItemRecord,
  PlaylistsManagerProps,
  PlaylistSummary,
  PlaylistDestination,
} from '@/components/admin/playlists/playlist-types';
const EMPTY_DESTINATIONS: PlaylistDestination[] = [];
export function PlaylistsManager({
  initialPlaylists,
  initialDestinations = EMPTY_DESTINATIONS,
  initialPlaylistId,
  initialItems,
  embedded = false,
  enableCuration = false,
  className,
}: PlaylistsManagerProps) {
  const [playlists, setPlaylists] = useState<EditablePlaylist[]>(() => sortPlaylists(initialPlaylists));
  const [destinations, setDestinations] = useState(initialDestinations);
  const initialDestination = initialDestinations.find(destination=>initialPlaylistId && destination.playlistId===initialPlaylistId && destination.status==='connected')
    ?? chooseInitialDestination(initialDestinations);
  const [selectedId, setSelectedId] = useState<string | null>(initialDestinations.length ? initialDestination?.playlistId ?? null : initialPlaylistId);
  const [selectedDestinationId, setSelectedDestinationId] = useState<string | null>(initialDestination?.id ?? null);
  const [items, setItems] = useState<PlaylistItemRecord[]>(() => sortItemsForDisplay(initialItems));
  const savedItems = useRef(sortItemsForDisplay(initialItems));
  const [isItemsDirty, setItemsDirty] = useState(false);
  const [curationState, setCurationState] = useState({
    dirty: false,
    busy: false,
  });
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { isPending, busy, runAction } = usePlaylistAction(setError);
  const [showDraftCollections, setShowDraftCollections] = useState(false);
  const {
    clearDragState,
    draggingId,
    dropAtEnd,
    dropPlacement,
    dropTargetId,
    handleCardDragOver,
    handleDragEnd,
    handleDragOver,
    handleDragStart,
    handleDropAtEnd,
    handleDropOnCard,
    handleDropOnPlaceholder,
  } = usePlaylistDragReorder({ setItems, setItemsDirty });

  useEffect(() => {
    setPlaylists(sortPlaylists(initialPlaylists));
    setDestinations(initialDestinations);
    setSelectedId(initialDestinations.length ? initialDestination?.playlistId ?? null : initialPlaylistId);
    setSelectedDestinationId(initialDestination?.id ?? null);
    savedItems.current = sortItemsForDisplay(initialItems);
    setItems(savedItems.current);
    setItemsDirty(false);
    clearDragState();
  }, [clearDragState, initialItems, initialPlaylistId, initialPlaylists, initialDestinations, initialDestination?.id, initialDestination?.playlistId]);

  const selectedPlaylist = useMemo(
    () => playlists.find((playlist) => playlist.id === selectedId) ?? null,
    [playlists, selectedId],
  );
  const selectedDestination = destinations.find(destination => destination.id === selectedDestinationId) ?? null;

  useEffect(() => {
    if (selectedPlaylist && getPlaylistGroup(selectedPlaylist) === 'draft') {
      setShowDraftCollections(true);
    }
  }, [selectedPlaylist]);

  const groupedPlaylists = useMemo(() => groupPlaylists(playlists), [playlists]);

  const catalogue = useGalleryModels();
  const familyHelpers = useMemo(() => buildFamilyHelpers(playlists, catalogue), [playlists, catalogue]);
  const modelHelpers = useMemo(() => buildModelHelpers(playlists, catalogue), [playlists, catalogue]);

  const syncPlaylistDetail = useCallback(
    (
      playlistId: string,
      nextPlaylist: PlaylistSummary | undefined,
      nextItems: PlaylistItemRecord[],
      basePlaylists?: EditablePlaylist[],
    ) => {
      setSelectedId(playlistId);
      savedItems.current = sortItemsForDisplay(nextItems);
      setItems(savedItems.current);
      setPlaylists((current) => {
        const source = basePlaylists ?? current;
        let found = false;
        const mapped = source.map((playlist) => {
          if (playlist.id !== playlistId) return playlist;
          found = true;
          const merged = nextPlaylist ? { ...playlist, ...nextPlaylist } : playlist;
          return {
            ...buildPlaylistUpdateFromItems(merged, nextItems),
            dirty: false,
            loading: false,
          };
        });
        if (!found && nextPlaylist) {
          mapped.push({
            ...buildPlaylistUpdateFromItems({ ...nextPlaylist }, nextItems),
            dirty: false,
            loading: false,
          });
        }
        return sortPlaylists(mapped);
      });
      setItemsDirty(false);
      clearDragState();
    },
    [clearDragState],
  );

  const refreshPlaylistItems = useCallback(
    async (playlistId: string, basePlaylists?: EditablePlaylist[]) => {
      const result = await fetchLegacyCollection(playlistId);
      syncPlaylistDetail(playlistId, result.playlist, result.items, basePlaylists);
    },
    [syncPlaylistDetail],
  );

  const refreshPlaylistsState = useCallback(
    async (preferredPlaylistId?: string | null) => {
      const res = await authFetch('/api/admin/playlists');
      if (!res.ok) {
        throw new Error(`Chargement des collections impossible (${res.status})`);
      }
      const json = await res.json().catch(() => ({ ok: false }));
      if (!json?.ok || !Array.isArray(json.playlists)) {
        throw new Error(json?.error ?? 'Impossible de charger les collections');
      }

      const nextPlaylists = sortPlaylists(
        (json.playlists as PlaylistSummary[]).map((playlist) => ({
          ...playlist,
        })),
      );
      const nextDestinations = Array.isArray(json.destinations) ? json.destinations as PlaylistDestination[] : destinations;
      setDestinations(nextDestinations);
      const preferredIsEditable = nextDestinations.length === 0 || nextDestinations.some(destination =>
        destination.playlistId === preferredPlaylistId && destination.editable);
      const preferredId = preferredPlaylistId && preferredIsEditable && nextPlaylists.some(playlist => playlist.id === preferredPlaylistId)
        ? preferredPlaylistId
        : (chooseInitialDestination(nextDestinations)?.playlistId ??
          (nextDestinations.length ? null : nextPlaylists.find(playlist => getPlaylistGroup(playlist) !== 'draft')?.id ?? nextPlaylists[0]?.id ?? null));

      if (preferredId) {
        await refreshPlaylistItems(preferredId, nextPlaylists);
        setSelectedDestinationId(current => nextDestinations.find(destination => destination.id === current && destination.playlistId === preferredId && destination.editable)?.id
          ?? nextDestinations.find(destination => destination.playlistId === preferredId && destination.editable)?.id ?? null);
      } else {
        setPlaylists(nextPlaylists);
        setSelectedId(null);
        setSelectedDestinationId(null);
        savedItems.current = [];
        setItems([]);
        setItemsDirty(false);
        clearDragState();
      }
      return { nextPlaylists, selectedId: preferredId };
    },
    [clearDragState, refreshPlaylistItems, destinations],
  );

  const {
    handleCreateMissingFamilyPlaylists,
    handleCreateMissingModelPlaylists,
    handleSeedAllFamilyPlaylists,
    handleSeedAllModelPlaylists,
    handleSeedFamilyPlaylist,
  } = usePlaylistHelperActions({
    refreshPlaylistsState,
    selectedId,
    setError,
    setFeedback,
    runAction,
  });

  const {
    showCreateForm,
    setShowCreateForm,
    createName,
    setCreateName,
    createSlug,
    setCreateSlug,
    createDescription,
    setCreateDescription,
    handleCreatePlaylist, handleCreateDestination,
  } = usePlaylistCreation({
    runAction,
    refreshPlaylistsState,
    setFeedback,
    setError,
  });

  const loadDestination = useCallback(async (id: string) => {
    if (!enableCuration || !destinations.some(entry => entry.playlistId === id && entry.supportsCuration)) {
      await refreshPlaylistItems(id);
      return;
    }
    setSelectedId(id);
    savedItems.current = [];
    setItems([]);
    setItemsDirty(false);
    clearDragState();
  }, [clearDragState, destinations, enableCuration, refreshPlaylistItems]);

  const { handleSelectPlaylist, handleSelectDestination, refreshProjection } = usePlaylistDestinationActions({
    busy, curationState, destinations, isItemsDirty, metadataDirty: Boolean(selectedPlaylist?.dirty),
    refreshPlaylistItems: loadDestination, runAction, setDestinations, setSelectedDestinationId, setError, setFeedback,
  });

  const handleFieldChange = useCallback((playlistId: string, field: 'name' | 'slug' | 'description', value: string) => {
    setPlaylists((current) =>
      sortPlaylists(
        current.map((playlist) =>
          playlist.id === playlistId
            ? {
                ...playlist,
                [field]: value,
                dirty: true,
              }
            : playlist,
        ),
      ),
    );
  }, []);

  const handleSavePlaylist = useCallback(
    (playlistId: string) => {
      const playlist = playlists.find((entry) => entry.id === playlistId);
      if (!playlist || playlist.isLocked) return;

      runAction(async () => {
        try {
          setFeedback(null);
          setError(null);
          setPlaylists((current) =>
            current.map((entry) => (entry.id === playlistId ? { ...entry, loading: true } : entry)),
          );
          const res = await authFetch(`/api/admin/playlists/${playlistId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: playlist.name.trim(),
              slug: playlist.slug.trim(),
              description: playlist.description?.trim() ? playlist.description.trim() : null,
            }),
          });
          const json = await res.json().catch(() => ({ ok: false }));
          if (!res.ok || !json?.ok) {
            throw new Error(json?.error ?? `Échec de l’enregistrement de la collection (${res.status})`);
          }

          await refreshPlaylistsState(playlistId);
          setFeedback('Collection enregistrée');
        } catch (saveError) {
          console.error('[PlaylistsManager] save playlist failed', saveError);
          setError(saveError instanceof Error ? saveError.message : 'Échec de l’enregistrement de la collection');
          setPlaylists((current) =>
            current.map((entry) => (entry.id === playlistId ? { ...entry, loading: false } : entry)),
          );
        }
      });
    },
    [playlists, refreshPlaylistsState, runAction],
  );

  const handleDeletePlaylist = useCallback(
    (playlistId: string) => {
      const playlist = playlists.find((entry) => entry.id === playlistId);
      if (!playlist || playlist.isLocked) return;
      if (!window.confirm(`Supprimer la collection « ${playlist.name} » ?`)) return;

      runAction(async () => {
        try {
          setFeedback(null);
          setError(null);
          const res = await authFetch(`/api/admin/playlists/${playlistId}`, {
            method: 'DELETE',
          });
          const json = await res.json().catch(() => ({ ok: false }));
          if (!res.ok || !json?.ok) {
            throw new Error(json?.error ?? `Échec de la suppression de la collection (${res.status})`);
          }

          const currentIndex = playlists.findIndex((entry) => entry.id === playlistId);
          const nextFallback =
            playlists.filter((entry) => entry.id !== playlistId).find((entry) => getPlaylistGroup(entry) !== 'draft')
              ?.id ??
            playlists.filter((entry) => entry.id !== playlistId)[Math.max(0, currentIndex - 1)]?.id ??
            null;
          await refreshPlaylistsState(nextFallback);
          setFeedback('Collection supprimée');
        } catch (deleteError) {
          console.error('[PlaylistsManager] delete playlist failed', deleteError);
          setError(deleteError instanceof Error ? deleteError.message : 'Échec de la suppression de la collection');
        }
      });
    },
    [playlists, refreshPlaylistsState, runAction],
  );

  const handleRemoveVideo = useCallback(
    (videoId: string) => {
      if (!selectedId) return;
      if (isItemsDirty) {
        setError('Enregistre ou annule le nouvel ordre avant de retirer une vidéo.');
        return;
      }
      if (
        !window.confirm(
          'Retirer ce média de la collection ? Une sélection automatique peut encore le proposer.',
        )
      )
        return;
      runAction(async () => {
        try {
          setFeedback(null);
          setError(null);
          const res = await authFetch(
            `/api/admin/playlists/${selectedId}/items?videoId=${encodeURIComponent(videoId)}`,
            {
              method: 'DELETE',
            },
          );
          const json = await res.json().catch(() => ({ ok: false }));
          if (!res.ok || !json?.ok) {
            throw new Error(json?.error ?? `Impossible de retirer le média (${res.status})`);
          }
          await refreshPlaylistItems(selectedId);
          await refreshProjection();
          setFeedback('Média retiré de la collection');
        } catch (removeError) {
          console.error('[PlaylistsManager] remove video failed', removeError);
          setError(removeError instanceof Error ? removeError.message : 'Impossible de retirer le média');
        }
      });
    },
    [isItemsDirty, refreshPlaylistItems, refreshProjection, runAction, selectedId],
  );

  const handleSaveItems = useCallback(() => {
    if (!selectedId) return;
    runAction(async () => {
      try {
        setError(null);
        setFeedback(null);
        const payload = serializePlaylistOrder(items);
        const res = await authFetch(`/api/admin/playlists/${selectedId}/items`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const json = await res.json().catch(() => ({ ok: false }));
        if (!res.ok || !json?.ok) {
          throw new Error(json?.error ?? `Échec de l’enregistrement de l’ordre (${res.status})`);
        }
        savedItems.current = items;
        setItemsDirty(false);
        setFeedback('Ordre de la collection enregistré');
        await refreshPlaylistItems(selectedId);
        await refreshProjection();
      } catch (saveError) {
        console.error('[PlaylistsManager] save items failed', saveError);
        setError(saveError instanceof Error ? saveError.message : 'Échec de l’enregistrement de l’ordre');
      }
    });
  }, [items, refreshPlaylistItems, refreshProjection, runAction, selectedId]);

  const missingFamilyCount = familyHelpers.filter((helper) => helper.status === 'missing').length;
  const missingModelCount = modelHelpers.filter((helper) => helper.status === 'missing').length;

  return (
    <div className={clsx('space-y-4', isItemsDirty && 'pb-28', className)}>
      <PlaylistFeedbackBanners error={error} feedback={feedback} />

      <div className="placement-stage">
      {destinations.length ? <DestinationPicker destinations={destinations} selectedId={selectedDestination?.id ?? null}
        onSelect={handleSelectDestination} disabled={isPending || curationState.busy}
        onCreateDestination={handleCreateDestination} onCreateMissingModelPlaylists={() => handleCreateMissingModelPlaylists()}
        createMissingModelPlaylistsDisabled={isItemsDirty || curationState.dirty || Boolean(selectedPlaylist?.dirty)} /> : null}

      <div className={clsx('grid min-w-0 grid-cols-1 gap-6', !destinations.length && 'lg:grid-cols-[250px_minmax(0,1fr)]')}>
        <section data-destination-editor className={clsx('min-w-0 space-y-6', !destinations.length && 'lg:col-start-2 lg:row-start-1')}>
          <PlaylistsManagerSelectionPanel
            destination={selectedDestination}
            enableCuration={enableCuration}
            onCurationStateChange={setCurationState}
            onCurationSaved={refreshProjection}
            draggingId={draggingId}
            dropAtEnd={dropAtEnd}
            dropPlacement={dropPlacement}
            dropTargetId={dropTargetId}
            isItemsDirty={isItemsDirty}
            isPending={isPending}
            items={items}
            onCardDragOver={handleCardDragOver}
            onDeletePlaylist={handleDeletePlaylist}
            onDragEnd={handleDragEnd}
            onDragOver={handleDragOver}
            onDragStart={handleDragStart}
            onDropAtEnd={handleDropAtEnd}
            onDropOnCard={handleDropOnCard}
            onDropOnPlaceholder={handleDropOnPlaceholder}
            onFieldChange={handleFieldChange}
            onRemoveVideo={handleRemoveVideo}
            onSaveItems={handleSaveItems}
            onSavePlaylist={handleSavePlaylist}
            onSeedFamilyPlaylist={handleSeedFamilyPlaylist}
            onMoveItem={(videoId, offset) => {
              setItems((current) => movePlaylistItem(current, videoId, offset));
              setItemsDirty(true);
            }}
            onCancelOrder={() => {
              setItems(savedItems.current);
              setItemsDirty(false);
              clearDragState();
            }}
            playlist={selectedPlaylist}
          />
        </section>
        {!destinations.length ? <PlaylistsSidebar groupedPlaylists={groupedPlaylists} destinations={destinations}
          onSelectDestination={handleSelectDestination} onSelectPlaylist={handleSelectPlaylist}
          pending={isPending || curationState.busy} enableCuration={enableCuration}
          selectedId={selectedId} selectedDestinationId={selectedDestination?.id ?? null}
          showDraftCollections={showDraftCollections} /> : null}
      </div>

      </div>
      <PlaylistsManagerToolbar
        createDescription={createDescription}
        createName={createName}
        createSlug={createSlug}
        draftCount={groupedPlaylists.draft.length}
        embedded={embedded}
        isPending={isPending || isItemsDirty || curationState.busy || curationState.dirty || Boolean(selectedPlaylist?.dirty)}
        enableCuration={enableCuration}
        missingFamilyCount={missingFamilyCount}
        missingModelCount={missingModelCount}
        onCreateDescriptionChange={setCreateDescription}
        onCreateMissingFamilyPlaylists={() => handleCreateMissingFamilyPlaylists()}
        onCreateMissingModelPlaylists={() => handleCreateMissingModelPlaylists()}
        onCreateNameChange={setCreateName}
        onCreateSlugChange={setCreateSlug}
        onCreateSubmit={handleCreatePlaylist}
        onSeedAllFamilyPlaylists={handleSeedAllFamilyPlaylists}
        onSeedAllModelPlaylists={handleSeedAllModelPlaylists}
        showCreateForm={showCreateForm}
        onToggleCreateForm={() => setShowCreateForm((current) => !current)}
        onToggleDraftCollections={() => setShowDraftCollections((current) => !current)}
        showDraftCollections={showDraftCollections}
      />

      {selectedPlaylist && isItemsDirty ? (
        <PlaylistOrderDirtyBar
          isPending={isPending}
          playlistName={selectedPlaylist.name}
          onSaveItems={handleSaveItems}
        />
      ) : null}
    </div>
  );
}
