import type { QueryExecutor } from '@/lib/db';
import { normalizeMetadata } from '../media-library-records';
import type { BrowseRow } from './browse-projection';

const isDigest = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

// An imported video without a personal job can only open its public recipe.
// The digest prefix locates a candidate. The complete evidence must match.
export async function publishedUploadRecipes(userId: string, rows: BrowseRow[], db: QueryExecutor) {
  const links = new Map<string, string>();
  if (process.env.MARKETING_MEDIA_ENABLED !== '1') return links;
  const candidates = rows.flatMap(row => {
    if (row.type !== 'asset' || row.source !== 'upload' || row.kind !== 'video' || !row.public_id ||
        row.jobId || row.outputId || row.trashed_at) return [];
    const { provider, requestDigest, sourceModel, sourceSha256, prompt } = normalizeMetadata(row.metadata);
    if (provider !== 'videorouter' || !isDigest(requestDigest) || !isDigest(sourceSha256) ||
        typeof sourceModel !== 'string' || !sourceModel || typeof prompt !== 'string' || !prompt.trim()) return [];
    return [{ asset_id: row.display_id, public_id: row.public_id, original: row.display_url,
      digest: requestDigest, video_id: 'job_external_videorouter_' + requestDigest.slice(0, 40) }];
  });
  if (!candidates.length) return links;

  const matches = await db.query<{ asset_id: string; video_id: string }>(`
    SELECT a.id AS asset_id, m.video_id
    FROM jsonb_to_recordset($2::jsonb) AS c(asset_id text, public_id text, original text, digest text, video_id text)
    JOIN media_assets a ON a.id=c.asset_id AND a.user_id=$1 AND a.public_id=c.public_id AND a.url=c.original
    JOIN marketing_media m ON m.video_id=c.video_id AND m.source_user_id=$1
    WHERE a.deleted_at IS NULL AND a.status='ready' AND a.kind='video' AND a.source='upload'
      AND a.source_job_id IS NULL AND a.source_output_id IS NULL
      AND a.metadata->>'provider'='videorouter' AND a.metadata->>'requestDigest'=c.digest
      AND a.metadata->>'sourceSha256' ~ '^[0-9a-f]{64}$'
      AND m.state='ready' AND NOT m.tombstone AND m.permission_confirmed
      AND m.publication @> '{"visibility":"public","indexable":true,"surface":"video","status":"completed"}'
      AND m.source_record @> '{"schemaVersion":"maxvideoai-videorouter-owned-example/v1","provider":"videorouter","billing":"external-no-maxvideoai-charge"}'
      AND m.source_record->>'videoAssetId'=a.public_id AND m.source_record->>'providerRequestDigest'=c.digest
      AND m.source_record->>'providerModel'=a.metadata->>'sourceModel'
      AND m.source_record #>> '{job,job_id}'=m.video_id AND m.source_record #>> '{job,user_id}'=$1
      AND m.source_record #>> '{job,video_url}'=a.url
      AND m.source_record #>> '{job,engine_id}'=m.publication->>'engine_id'
      AND m.recreation_snapshot->>'engineId'=m.publication->>'engine_id'
      AND m.source_record #> '{job,settings_snapshot}'=m.recreation_snapshot
      AND m.publication->'settings_snapshot'=m.recreation_snapshot
      AND m.publication->>'prompt'=a.metadata->>'prompt' AND m.recreation_snapshot->>'prompt'=a.metadata->>'prompt'
      AND EXISTS (SELECT 1 FROM jsonb_array_elements(m.files) file
        WHERE file->>'sourceUrl'=a.url AND file->>'url'=m.publication->>'video_url'
          AND file->>'sha256'=a.metadata->>'sourceSha256')
  `, [userId, JSON.stringify(candidates)]);
  for (const match of matches) links.set(match.asset_id, match.video_id);
  return links;
}
