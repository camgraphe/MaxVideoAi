import { withDbTransaction } from '@/lib/db';
import { isPublicStarterMediaUrl, STARTER_MEDIA_SLUGS } from '@/lib/starter-media';
import { STARTER_SOURCE_AVAILABLE_SQL } from '@/server/starter-media';
import { PUBLIC_VIDEO_SOURCE_ELIGIBILITY } from '@/server/videos-query';
import { marketingVideoReader } from '@/server/marketing-media/public-read';
import { assertLegacyPlaylistEditable, curationSchemaAvailable, CurationError, getCurationAliases } from './curation-store';

/** Insert relative to what the visitor sees. Keep existing rows (including pins)
 * intact, and do not move a previous placement when a request is retried. */
export async function insertLegacyPlacement(playlistId: string, videoId: string, placement: 'first' | 'last') {
  return withDbTransaction(async db => {
    const slug = await assertLegacyPlaylistEditable(db, playlistId);
    if (getCurationAliases(slug) && await curationSchemaAvailable(db)) {
      throw new CurationError('Ouvre Pages exemples pour choisir la position et vérifier l’aperçu.', 409);
    }
    const [existing] = await db.query(
      'SELECT 1 FROM playlist_items WHERE playlist_id = $1 AND video_id = $2', [playlistId, videoId],
    );
    if (existing) return { slug, added: false };

    const starter = slug === STARTER_MEDIA_SLUGS.audio ? 'audio' : slug === STARTER_MEDIA_SLUGS.image ? 'image' : null;
    if (starter) {
      // Same source, visibility and URL restrictions as listStarterMedia.
      const [row] = await db.query<{ src: string | null }>(
        `SELECT CASE WHEN j.surface = 'audio' THEN j.audio_url ELSE j.thumb_url END AS src
         FROM app_jobs j JOIN playlists p ON p.id = $1 AND p.is_public
         WHERE j.job_id = $2 AND j.surface = $3 AND j.visibility = 'public'
           AND COALESCE(j.indexable, TRUE) AND j.hidden IS NOT TRUE
           AND ${STARTER_SOURCE_AVAILABLE_SQL} FOR SHARE OF j`,
        [playlistId, videoId, starter],
      );
      if (!isPublicStarterMediaUrl(row?.src, starter)) {
        throw new CurationError('Le média doit être public et disposer d’un fichier compatible avec les exemples de l’application.', 409);
      }
    } else {
      const [video] = await marketingVideoReader(db).query(
        `SELECT 1 FROM app_jobs WHERE job_id = $1 AND visibility = 'public'
           AND COALESCE(indexable, TRUE) AND hidden IS NOT TRUE AND ${PUBLIC_VIDEO_SOURCE_ELIGIBILITY}`, [videoId],
      );
      if (!video) throw new CurationError('Choisis une vidéo publiée et disponible.', 409);
    }
    const ascending = Boolean(starter);
    const insertAtLowRank = (placement === 'first') === ascending;
    const [bounds] = await db.query<{ low: number | null; high: number | null }>(
      'SELECT MIN(order_index) AS low, MAX(order_index) AS high FROM playlist_items WHERE playlist_id = $1',
      [playlistId],
    );
    let rank = Number(bounds?.high ?? -1) + 1;
    if (insertAtLowRank) {
      rank = 0;
      if (bounds?.low != null && Number(bounds.low) <= 0) {
        await db.query('UPDATE playlist_items SET order_index=order_index+$2 WHERE playlist_id=$1',
          [playlistId, 1 - Number(bounds.low)]);
      }
    }
    await db.query(
      'INSERT INTO playlist_items(playlist_id,video_id,order_index,pinned) VALUES ($1,$2,$3,FALSE)',
      [playlistId, videoId, rank],
    );
    return { slug, added: true };
  });
}
