import { query, type QueryExecutor } from '@/lib/db';
import type { ToolAssetRef } from '@/lib/toolbox/contract';

type Row = { settings_snapshot: Record<string, unknown>; sample_id: string | null; sample_job: string | null; sample_output: string | null };

/** Match the exact input of an owned, completed voice job, never its mixed output. */
export async function readOwnedVoiceRecord(userId: string, jobId: string, executor: QueryExecutor = { query }) {
  const [row] = await executor.query<Row>(`
    SELECT j.settings_snapshot, output.job_id AS sample_job, output.id AS sample_output,
      (SELECT a.public_id FROM media_assets a
       WHERE a.user_id = $1 AND a.kind = 'audio' AND a.status = 'ready' AND a.deleted_at IS NULL
         AND a.url = j.settings_snapshot #>> '{refs,voiceSampleUrl}'
         AND (a.source_job_id IS NULL OR EXISTS (SELECT 1 FROM app_jobs src WHERE src.job_id = a.source_job_id
           AND src.user_id = $1 AND src.status = 'completed' AND src.hidden IS NOT TRUE))
       ORDER BY a.public_id LIMIT 1) AS sample_id
    FROM app_jobs j
    LEFT JOIN LATERAL (
      SELECT o.id, o.job_id FROM job_outputs o JOIN app_jobs source ON source.job_id = o.job_id
      WHERE o.user_id = $1 AND source.user_id = $1 AND o.kind = 'audio' AND o.status = 'ready'
        AND source.status = 'completed' AND source.hidden IS NOT TRUE
        AND COALESCE(o.storage_url, o.url) = j.settings_snapshot #>> '{refs,voiceSampleUrl}'
        AND NOT EXISTS (SELECT 1 FROM media_assets blocked WHERE blocked.user_id = $1
          AND blocked.url = COALESCE(o.storage_url, o.url) AND blocked.deleted_at IS NOT NULL)
      ORDER BY o.id LIMIT 1
    ) output ON TRUE
    WHERE j.user_id = $1 AND j.job_id = $2 AND j.surface = 'audio'
      AND j.hidden IS NOT TRUE AND j.status = 'completed'
      AND j.settings_snapshot->>'pack' IN ('voice_only','cinematic_voice') LIMIT 1`, [userId, jobId]);
  if (!row?.settings_snapshot) return null;
  const asset: ToolAssetRef | null = row.sample_id ? { type: 'asset', kind: 'audio', assetId: row.sample_id }
    : row.sample_job && row.sample_output ? { type: 'job-output', kind: 'audio', jobId: row.sample_job, outputId: row.sample_output } : null;
  return { settings: row.settings_snapshot, asset };
}
