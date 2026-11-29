import { randomUUID } from 'node:crypto';

type Query = <T = unknown>(sql: string, params?: unknown[]) => Promise<T[]>;

export function isWanReferenceOutput(snapshot: unknown) {
  if (!snapshot || typeof snapshot !== 'object') return false;
  return (
    ('wanReferenceRecoveryHash' in snapshot && typeof snapshot.wanReferenceRecoveryHash === 'string') ||
    ('recoveryReason' in snapshot && snapshot.recoveryReason === 'reference_download_failed')
  );
}

export function isWanOutputObserved(snapshot: unknown) {
  return Boolean(
    snapshot &&
      typeof snapshot === 'object' &&
      'wanOutputObserved' in snapshot &&
      snapshot.wanOutputObserved === true,
  );
}

/** A late status response can outlive the polling lease. Only the current supplier may copy a ready output. */
export async function claimWanReferenceOutput(
  job: { job_id: string; provider?: string; provider_job_id: string },
  attemptId: number,
  query: Query,
) {
  const token = randomUUID();
  const rows = await query(
    `WITH owner AS (
      SELECT id FROM app_jobs WHERE job_id=$1 AND provider=$2 AND provider_job_id=$3
        AND status IN ('pending','queued','running','processing','in_progress') AND video_url IS NULL FOR UPDATE
    )
    UPDATE provider_attempts a SET request_snapshot=request_snapshot || jsonb_build_object('wanOutputObserved',true,
      'wanCopyToken',$5::text,'wanCopyUntil',now()+interval '10 minutes')
    FROM owner WHERE a.job_id=owner.id AND a.id=$4 AND a.status IN ('accepted','polling')
      AND a.fallback_to_attempt_id IS NULL AND a.provider_job_id=$3
      AND COALESCE((request_snapshot->>'wanCopyUntil')::timestamptz,'-infinity')<=now()
    RETURNING a.id`,
    [job.job_id, job.provider, job.provider_job_id, attemptId, token],
  );
  if (!rows.length) return null;
  return async () => {
    await query(
      `UPDATE provider_attempts SET request_snapshot=request_snapshot - 'wanCopyToken' - 'wanCopyUntil'
      WHERE id=$1 AND request_snapshot->>'wanCopyToken'=$2`,
      [attemptId, token],
    );
  };
}
