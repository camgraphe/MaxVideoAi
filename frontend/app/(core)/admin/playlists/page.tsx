import { curationSchemaAvailable } from '@/server/playlists/curation-store';
import { notFound } from 'next/navigation';
import { galleryModelOptions } from '@/server/admin-model-options';
import { GalleryModels } from '@/components/admin/ModelOptions.client';
import { PlaylistsManager } from '@/components/admin/PlaylistsManager';
import { AdminPageHeader } from '@/components/admin-system/shell/AdminPageHeader';
import { requireAdmin } from '@/server/admin';
import { getPlaylistItems, listPlaylists } from '@/server/playlists';
import { loadPlaylistDestinations } from '@/server/playlists/destinations';

export const metadata = { title: 'Pages exemples' };
export const dynamic = 'force-dynamic';

export default async function AdminPlaylistsPage({searchParams}:{searchParams?:Promise<{playlistId?:string; starter?:string}>}) {
  try {
    await requireAdmin();
  } catch (error) {
    console.warn('[admin/playlists] access denied', error);
    notFound();
  }

  const [playlists, enableCuration] = await Promise.all([listPlaylists(), curationSchemaAvailable()]);
  const destinations = await loadPlaylistDestinations(playlists);
  const { playlistId, starter } = await searchParams ?? {};
  const requested = playlistId ?? (starter === 'audio' || starter === 'image'
    ? destinations.find(entry => entry.kind === starter && entry.status === 'connected')?.playlistId
    : undefined);
  const initialId = destinations.find(destination=>requested && destination.playlistId===requested && destination.status==='connected')?.playlistId
    ?? destinations.find((destination) => destination.id === 'examples' && destination.status === 'connected')?.playlistId
    ?? destinations.find((destination) => destination.kind === 'family' && destination.status === 'connected')?.playlistId
    ?? destinations.find((destination) => destination.status === 'connected')?.playlistId
    ?? null;
  const initialDestination = destinations.find(destination => destination.playlistId === initialId);
  const usesEditor = enableCuration && initialDestination?.supportsCuration;
  const initialItems = initialId && !usesEditor ? await getPlaylistItems(initialId) : [];

  return (
    <div className="flex flex-col gap-3">
      {destinations.length ? null : <AdminPageHeader title="Pages exemples"/>}

      {requested && requested !== initialId ?
        <p role="alert" className="ar-alert">La page demandée est indisponible. Choisis une autre galerie.</p> : null}
      <GalleryModels options={galleryModelOptions()}>
        <PlaylistsManager
          initialPlaylists={playlists}
          initialDestinations={destinations}
          initialPlaylistId={initialId}
          initialItems={initialItems}
          enableCuration={enableCuration}
          embedded
        />
      </GalleryModels>
    </div>
  );
}
