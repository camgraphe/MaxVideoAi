import { query } from '@/lib/db';
import { hasStoredLibraryThumbnail } from '@/lib/library-image';
import { isPlaceholderThumbnail } from '@/lib/thumbnail-placeholder';
import type { DbMediaAssetRow } from '../media-library-records';

/** Promotion can precede the final poster. Only adopt the ready, matching owned output on replay. */
export async function adoptFinalOutputPoster(asset: DbMediaAssetRow, original: string, thumb: string | null) {
  if (!asset.user_id || !asset.source_output_id || !asset.source_job_id || !thumb
    || !isPlaceholderThumbnail(asset.thumb_url) || !hasStoredLibraryThumbnail({ url: original, thumbUrl: thumb }, 'persist')) return asset;

  const [updated] = await query<DbMediaAssetRow>(
    `WITH repaired AS (
       UPDATE media_assets m
          SET thumb_url=o.thumb_url,
              metadata=jsonb_set(COALESCE(m.metadata,'{}'::jsonb),'{thumbUrl}',to_jsonb(o.thumb_url)),
              updated_at=NOW()
         FROM job_outputs o
        WHERE m.id=$1 AND m.user_id=$2 AND m.url=$3 AND m.thumb_url IS NOT DISTINCT FROM $4::text
          AND m.deleted_at IS NULL AND m.status='ready' AND m.source='saved_job_output'
          AND m.source_output_id=$5 AND m.source_job_id=$6 AND m.kind=$7
          AND COALESCE(m.metadata->>'originUrl',m.url)=$8
          AND (m.metadata->>'thumbUrl' IS NULL OR m.metadata->>'thumbUrl'=$4::text)
          AND o.id=m.source_output_id AND o.job_id=m.source_job_id AND o.user_id=m.user_id
          AND o.kind=m.kind AND o.status='ready' AND COALESCE(o.storage_url,o.url)=$8 AND o.thumb_url=$9
       RETURNING m.*
     ), mirrored AS (
       UPDATE user_assets u
          SET metadata=jsonb_set(COALESCE(u.metadata,'{}'::jsonb),'{thumbUrl}',to_jsonb(r.thumb_url))
         FROM repaired r
        WHERE u.asset_id=r.id AND u.user_id=r.user_id AND u.url=r.url
          AND (u.metadata->>'thumbUrl' IS NULL OR u.metadata->>'thumbUrl'=$4::text)
          AND (u.metadata->>'sourceOutputId' IS NULL OR u.metadata->>'sourceOutputId'=r.source_output_id)
     ) SELECT * FROM repaired`,
    [asset.id, asset.user_id, asset.url, asset.thumb_url, asset.source_output_id, asset.source_job_id, asset.kind, original, thumb]
  );
  return updated ?? asset;
}
