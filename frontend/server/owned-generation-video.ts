import { query } from '@/lib/db';
import { getGenerationStatus } from '@/server/generations/generation-status';

/** Recheck visibility on access, including video and frame tombstones. Historical jobs may have no output rows. */
export async function visibleGenerationMedia(userId: string, jobId: string, frame: boolean) {
  const active = await query<{job_id: string}>(
    `SELECT j.job_id FROM app_jobs j
      WHERE j.job_id = $1 AND j.user_id = $2 AND j.hidden IS NOT TRUE
        AND NOT EXISTS (
          SELECT 1 FROM job_outputs o WHERE o.job_id = j.job_id AND o.user_id = j.user_id
            AND o.status = 'deleted' AND (o.kind = 'video' OR ($3::boolean AND o.metadata->>'role' = 'last_frame'))
        ) LIMIT 1`,
    [jobId, userId, frame],
  );
  if (!active.length) return null;
  const status = await getGenerationStatus({userId, jobId});
  return status?.status === 'completed' ? status.result : null;
}
