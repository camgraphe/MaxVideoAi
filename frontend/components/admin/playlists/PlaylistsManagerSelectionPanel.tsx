'use client';

import { PlacementEditor } from './PlacementEditor';
import type { ComponentProps } from 'react';
import { PlaylistDetailsPanel } from '@/components/admin/playlists/PlaylistDetailsPanel';
import { PlaylistItemsSection } from '@/components/admin/playlists/PlaylistItemsSection';
import type { EditablePlaylist, PlaylistDestination } from '@/components/admin/playlists/playlist-types';

type PlaylistItemsSectionProps = ComponentProps<typeof PlaylistItemsSection>;

type PlaylistsManagerSelectionPanelProps = PlaylistItemsSectionProps & {
  destination?: PlaylistDestination | null;
  enableCuration?: boolean;
  onCurationStateChange?: (state: { dirty: boolean; busy: boolean }) => void;
  onCurationSaved?: () => void | Promise<void>;
  onDeletePlaylist: (playlistId: string) => void;
  onFieldChange: (playlistId: string, field: 'name' | 'slug' | 'description', value: string) => void;
  onSavePlaylist: (playlistId: string) => void;
  onSeedFamilyPlaylist: (familyId: string) => void;
  playlist: EditablePlaylist | null;
};

export function PlaylistsManagerSelectionPanel({
  destination,
  playlist,
  enableCuration = false,
  onCurationStateChange,
  onCurationSaved,
  isPending,
  onDeletePlaylist,
  onFieldChange,
  onSavePlaylist,
  onSeedFamilyPlaylist,
  ...itemsSectionProps
}: PlaylistsManagerSelectionPanelProps) {
  if (!playlist || (destination && !destination.editable)) {
    return (
      <div className="rounded-card border border-dashed border-hairline bg-surface p-10 text-center text-sm text-text-secondary">
        {destination?.warning ?? 'Choisis une page active pour organiser ses vidéos.'}
      </div>
    );
  }

  const usesCuration = enableCuration && (destination
    ? ['examples', 'family', 'model'].includes(destination.kind)
    : ['examplesHub', 'family', 'model'].includes(playlist.surfaceRole));
  const legacyEditor = (
    <>
      {playlist.surfaceRole === 'family' ? (
        <p className="text-xs text-text-secondary">
          Cette liste fixe les premières positions. Les autres vidéos éligibles de la famille peuvent suivre.
        </p>
      ) : null}
      <PlaylistItemsSection isPending={isPending}
        surface={destination?.kind === 'image' || destination?.kind === 'audio' ? destination.kind : undefined}
        {...itemsSectionProps} />
      <details className="border-t border-border pt-4">
        <summary className="cursor-pointer text-xs font-medium text-text-secondary">
          Détails et gestion de la collection
        </summary>
        <PlaylistDetailsPanel
          isPending={isPending || itemsSectionProps.isItemsDirty}
          onDeletePlaylist={onDeletePlaylist}
          onFieldChange={onFieldChange}
          onSavePlaylist={onSavePlaylist}
          onSeedFamilyPlaylist={onSeedFamilyPlaylist}
          playlist={playlist}
        />
      </details>
    </>
  );
  return (
    <>
      {usesCuration ? (
        <PlacementEditor
          key={`${destination?.id ?? playlist.id}:${playlist.id}`}
          playlistId={playlist.id}
          onStateChange={onCurationStateChange}
          onSaved={onCurationSaved}
          fallback={legacyEditor}
        />
      ) : (
        legacyEditor
      )}
      {destination?.sourceSlugs.length ? <details data-source-chain className="border-t border-border py-3 text-xs text-text-secondary">
        <summary className="cursor-pointer font-medium">
          {destination.kind === 'audio' ? 'Origine des pistes' : destination.kind === 'image' ? 'Origine des images' : 'Origine des vidéos'}
        </summary>
        <p className="pt-2">Collections utilisées · {destination.sourceSlugs.join(' → ')}</p>
      </details> : null}
    </>
  );
}
