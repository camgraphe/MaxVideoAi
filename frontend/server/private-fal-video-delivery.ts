import { query } from '@/lib/db';
import { PROVIDER_VIDEO_COPY_RETRY_MESSAGE } from './provider-output-policy';
import { isOwnedPrivateVideoOutput } from '@/server/owned-private-video-output';
import { ensureJobThumbnail } from '@/server/thumbnails';

const ACTIVE = ['pending', 'queued', 'running', 'processing', 'in_progress'];
export const PRIVATE_FAL_DELIVERY_LEASE_MS = 6 * 60_000;

/** The accepted provider request is the recovery identity. A receipt can enqueue it once without downloading. */
export async function queuePrivateFalDelivery(job: { jobId: string; engineId: string; requestId: string }) {
  await query(
    `UPDATE app_jobs
        SET status = 'processing', progress = GREATEST(COALESCE(progress, 0), 90),
            provider = 'fal', provider_job_id = $3, message = $4, provisional = FALSE,
            settings_snapshot = jsonb_set(COALESCE(settings_snapshot, '{}'::jsonb),
              '{providerVideoCopy}', jsonb_build_object('queuedAt', clock_timestamp()), true),
            updated_at = NOW()
      WHERE job_id = $1 AND engine_id = $2 AND visibility = 'private'
        AND COALESCE(provider, 'fal') = 'fal' AND (provider_job_id = $3 OR provider_job_id IS NULL)
        AND status = ANY($5::text[]) AND NULLIF(video_url, '') IS NULL
        AND jsonb_typeof(settings_snapshot->'providerVideoCopy') IS DISTINCT FROM 'object'`,
    [job.jobId, job.engineId, job.requestId, PROVIDER_VIDEO_COPY_RETRY_MESSAGE, ACTIVE],
  );
}

/** A missing poster can be filled after the original is already downloadable. */
export async function persistPrivateFalVideoThumbnail(job: {
  jobId: string; userId: string | null; aspectRatio: string | null; videoUrl: string; thumbUrl: string | null;
}) {
  if (!job.userId) return;
  const generated = await ensureJobThumbnail({
    jobId: job.jobId, userId: job.userId, privateOutput: true, videoUrl: job.videoUrl,
    aspectRatio: job.aspectRatio ?? undefined, existingThumbUrl: job.thumbUrl ?? undefined, force: true,
  });
  if (!isOwnedPrivateVideoOutput(generated, job.userId)) return;
  await query(
    `WITH applied AS (
       UPDATE app_jobs SET thumb_url = $5, preview_frame = $5, updated_at = NOW()
        WHERE job_id = $1 AND user_id::text = $2 AND video_url = $3 AND thumb_url IS NOT DISTINCT FROM $4
          AND visibility = 'private' AND status = 'completed'
        RETURNING job_id, user_id
     )
     UPDATE job_outputs o SET thumb_url = $5, updated_at = NOW()
       FROM applied
      WHERE o.job_id = applied.job_id AND o.user_id = applied.user_id AND o.url = $3
        AND o.kind = 'video' AND o.status = 'ready' AND o.thumb_url IS NOT DISTINCT FROM $4`,
    [job.jobId, job.userId, job.videoUrl, job.thumbUrl, generated],
  );
}
