import { assertLegacyPlaylistEditable, CurationError, lockCuration } from './curation-store';
import { REVIEWED_HAPPYWAN_EXAMPLE } from '@/lib/marketing-media';
import { HAPPYWAN_EXAMPLE_IMPORT_SCHEMA, HAPPYWAN_REVIEWED_EXAMPLE_EVIDENCE_SHA256, record } from '@/server/marketing-media/snapshot';
import { marketingMediaEnabled, readMarketingRow } from '@/server/marketing-media/store';
import { query, withDbTransaction, type QueryExecutor } from '@/lib/db';
import { mapCreatedPlaylistRow, type CreatedPlaylistRow } from './mappers';
import { isLockedPlaylistSlug } from './runtime-meta';
import { assertDestinationWritable, DestinationWriteError } from './destination-protection';
import type { MutablePlaylistFields, PlaylistRecord } from './types';

export class LockedPlaylistError extends Error {
  constructor(message = 'This collection is locked by runtime configuration') {
    super(message);
    this.name = 'LockedPlaylistError';
  }
}

type PlaylistRoutingState = { slug: string; is_public: boolean };

async function assertPlaylistCanEditDetails(db: QueryExecutor, playlistId: string): Promise<PlaylistRoutingState> {
  await lockCuration(db, playlistId);
  await assertDestinationWritable(db, playlistId);
  const [playlist] = await db.query<PlaylistRoutingState>('SELECT slug,is_public FROM playlists WHERE id=$1 FOR UPDATE', [playlistId]);
  if (!playlist) throw new Error('Playlist not found');
  if (isLockedPlaylistSlug(playlist.slug)) throw new LockedPlaylistError();
  return playlist;
}

export async function createPlaylist(payload: {
  slug: string;
  name: string;
  description?: string | null;
  isPublic?: boolean;
  userId?: string | null;
}): Promise<PlaylistRecord> {
  const rows = await query<CreatedPlaylistRow>(
    `INSERT INTO playlists (slug, name, description, is_public, created_by, updated_by)
     VALUES ($1, $2, $3, COALESCE($4, TRUE), $5, $5)
     RETURNING id, slug, name, description, is_public, created_at, updated_at`,
    [payload.slug, payload.name, payload.description ?? null, payload.isPublic, payload.userId ?? null]
  );

  const row = rows[0];
  if (!row) {
    throw new Error('Failed to create playlist');
  }

  return mapCreatedPlaylistRow(row);
}

export async function updatePlaylist(
  playlistId: string,
  payload: MutablePlaylistFields,
): Promise<{ previousSlug: string; slug: string } | null> {
  const updates: string[] = [];
  const params: unknown[] = [];

  if (typeof payload.slug === 'string') {
    params.push(payload.slug);
    updates.push(`slug = $${params.length}`);
  }
  if (typeof payload.name === 'string') {
    params.push(payload.name);
    updates.push(`name = $${params.length}`);
  }
  if (payload.description !== undefined) {
    params.push(payload.description);
    updates.push(`description = $${params.length}`);
  }
  if (typeof payload.isPublic === 'boolean') {
    params.push(payload.isPublic);
    updates.push(`is_public = $${params.length}`);
  }

  if (!updates.length) {
    return null;
  }

  const updatedByIndex = params.length + 1;
  const playlistIdIndex = params.length + 2;
  params.push(payload.userId ?? null);
  params.push(playlistId);

  return withDbTransaction(async db => {
    const previous = await assertPlaylistCanEditDetails(db, playlistId);
    if (payload.slug && isLockedPlaylistSlug(payload.slug)) throw new LockedPlaylistError();
    const [updated] = await db.query<PlaylistRoutingState>(
      `UPDATE playlists
     SET ${updates.join(', ')}, updated_at = NOW(), updated_by = $${updatedByIndex}
     WHERE id = $${playlistIdIndex}
     RETURNING slug,is_public`,
      params
    );
    if (!updated || (previous.slug === updated.slug && previous.is_public === updated.is_public)) return null;
    return { previousSlug: previous.slug, slug: updated.slug };
  });
}

export async function deletePlaylist(playlistId: string): Promise<string> {
  return withDbTransaction(async db => {
    const { slug } = await assertPlaylistCanEditDetails(db, playlistId);
    await db.query(`DELETE FROM playlist_items WHERE playlist_id = $1`, [playlistId]);
    await db.query(`DELETE FROM playlists WHERE id = $1`, [playlistId]);
    return slug;
  });
}

type ReviewedPlacementResult = { slug: string; added: boolean };

export function appendPlaylistItem(playlistId: string, videoId: string): Promise<string>;
export function appendPlaylistItem(playlistId: string, videoId: string,
  placement: typeof REVIEWED_HAPPYWAN_EXAMPLE.placement): Promise<ReviewedPlacementResult>;
export async function appendPlaylistItem(playlistId: string, videoId: string, placement?: typeof REVIEWED_HAPPYWAN_EXAMPLE.placement) {
  return withDbTransaction(async executor => {
    const slug = await assertLegacyPlaylistEditable(executor, playlistId);
    if (!placement) {
      await appendPlaylistItemWithExecutor(executor, playlistId, videoId);
      return slug;
    }

    if (videoId !== REVIEWED_HAPPYWAN_EXAMPLE.videoId)
      throw new CurationError('Select the reviewed HappyWan film.', 409);
    const [collection] = await executor.query<PlaylistRoutingState>(
      'SELECT slug,is_public FROM playlists WHERE id=$1 FOR SHARE', [playlistId],
    );
    if (collection?.slug !== REVIEWED_HAPPYWAN_EXAMPLE.collectionSlug || collection.is_public !== true)
      throw new CurationError('Choose the public HappyWan Examples collection.', 409);
    const publication = marketingMediaEnabled() ? await readMarketingRow(videoId, executor, true) : null;
    if (publication?.state !== 'ready' || publication.publication.visibility !== 'public' || publication.publication.indexable !== true
      || publication.source_fingerprint !== HAPPYWAN_REVIEWED_EXAMPLE_EVIDENCE_SHA256
      || record(publication.source_record).schemaVersion !== HAPPYWAN_EXAMPLE_IMPORT_SCHEMA)
      throw new CurationError('Publish the reviewed HappyWan film on the site before adding it.', 409);
    const [placed] = await executor.query('SELECT 1 FROM playlist_items WHERE playlist_id=$1 AND video_id=$2', [playlistId, videoId]);
    if (placed) return { slug, added: false };
    await appendPlaylistItemWithExecutor(executor, playlistId, videoId);
    return { slug, added: true };
  });
}

export async function removePlaylistItem(playlistId: string, videoId: string): Promise<string> {
  return withDbTransaction(async executor => {
    const slug = await assertLegacyPlaylistEditable(executor, playlistId);
    await executor.query(`DELETE FROM playlist_items WHERE playlist_id = $1 AND video_id = $2`, [playlistId, videoId]);
    return slug;
  });
}

export async function reorderPlaylistItems(
  playlistId: string,
  order: Array<{ videoId: string; pinned?: boolean }>
): Promise<string> {
  return withDbTransaction(async (executor) => {
    const slug = await assertLegacyPlaylistEditable(executor, playlistId);
    await executor.query(`DELETE FROM playlist_items WHERE playlist_id = $1`, [playlistId]);
    if (!order.length) return slug;

    const values: unknown[] = [];
    const inserts: string[] = [];
    order.forEach((item, index) => {
      values.push(playlistId, item.videoId, index, Boolean(item.pinned));
      const base = values.length;
      inserts.push(`($${base - 3}, $${base - 2}, $${base - 1}, $${base})`);
    });

    await executor.query(
      `INSERT INTO playlist_items (playlist_id, video_id, order_index, pinned)
       VALUES ${inserts.join(', ')}`,
      values
    );
    return slug;
  });
}

async function appendPlaylistItemWithExecutor(
  executor: QueryExecutor,
  playlistId: string,
  videoId: string
): Promise<void> {
  const rows = await executor.query<{ max: number }>(
    `SELECT COALESCE(MAX(order_index), 0) AS max FROM playlist_items WHERE playlist_id = $1`,
    [playlistId]
  );
  const nextOrder = Number(rows[0]?.max ?? 0) + 1;
  await executor.query(
    `INSERT INTO playlist_items (playlist_id, video_id, order_index)
     VALUES ($1, $2, $3)
     ON CONFLICT (playlist_id, video_id)
     DO UPDATE SET order_index = EXCLUDED.order_index, pinned = FALSE`,
    [playlistId, videoId, nextOrder]
  );
}

export function isPlaylistLockedError(error: unknown): error is LockedPlaylistError {
  return error instanceof LockedPlaylistError || error instanceof DestinationWriteError;
}
