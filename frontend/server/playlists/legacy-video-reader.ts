import { marketingVideoReader } from '@/server/marketing-media/public-read';
import { query, type QueryExecutor } from '@/lib/db';
import { mapGalleryVideoRow, type VideoRow } from '../videos-normalization';
import { imageThumbFallbackSelect, PUBLIC_VIDEO_SOURCE_ELIGIBILITY, videoOutputDimensionSelect } from '../videos-query';
const PUBLIC_VIDEO_PREDICATE_PLAYLIST = `
  aj.visibility = 'public'
  AND COALESCE(aj.indexable, TRUE)
`;

type LegacyPlaylistOptions = { slug: string; limit?: number; engineAliases?: string[] | null; requirePlayableSource?: boolean };

/** The public direct reader's legacy query, also usable inside a preview transaction. */
export async function readLegacyPlaylistVideos({ slug, limit, engineAliases, requirePlayableSource }: LegacyPlaylistOptions, db: QueryExecutor = { query }) {
  const params: unknown[] = [slug];
  const videoSource = requirePlayableSource ? `(SELECT * FROM app_jobs WHERE ${PUBLIC_VIDEO_SOURCE_ELIGIBILITY})` : 'app_jobs';
  const aliasFilter =
    Array.isArray(engineAliases)
      ? (() => {
          params.push(engineAliases.map((value) => value.trim().toLowerCase()).filter(Boolean));
          return `AND LOWER(aj.engine_id) = ANY($${params.length}::text[])`;
        })()
      : '';
  const limitClause =
    typeof limit === 'number'
      ? (() => {
          params.push(limit);
          return `LIMIT $${params.length}`;
        })()
      : '';

  const rows = await marketingVideoReader(db).query<VideoRow & { order_index: number }>(
    `
      SELECT aj.job_id, aj.user_id, aj.engine_id, aj.engine_label, aj.duration_sec, aj.prompt,
             COALESCE(NULLIF(aj.thumb_url, ''), (${imageThumbFallbackSelect('aj')})) AS thumb_url,
             aj.video_url, to_jsonb(aj)->>'preview_video_url' AS preview_video_url,
             to_jsonb(aj)->'marketing_hover_preview' AS marketing_hover_preview, to_jsonb(aj)->'keyframe_urls' AS keyframe_urls,
             aj.aspect_ratio, (${videoOutputDimensionSelect('aj', 'width')}) AS output_width, (${videoOutputDimensionSelect('aj', 'height')}) AS output_height,
             aj.has_audio, aj.can_upscale, aj.created_at, aj.visibility,
             aj.indexable, aj.featured, aj.featured_order, aj.final_price_cents, aj.currency, aj.pricing_snapshot, pi.order_index
      FROM playlists p
      JOIN playlist_items pi ON pi.playlist_id = p.id
      JOIN ${videoSource} aj ON aj.job_id = pi.video_id
      WHERE p.slug = $1
        AND p.is_public = TRUE
        AND ${PUBLIC_VIDEO_PREDICATE_PLAYLIST}
        ${aliasFilter}
      ORDER BY
        CASE WHEN pi.order_index IS NULL THEN 1 ELSE 0 END,
        pi.order_index DESC,
        aj.created_at DESC
      ${limitClause}
    `,
    params
  );
  return rows.map(mapGalleryVideoRow);
}
