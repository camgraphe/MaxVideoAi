import { query } from '@/lib/db';
import type { WebhookIdentifiers } from './fal-webhook-mapping-types';
import type { AppJobRow } from './fal-webhook-types';

export type FalWebhookJobBinding = { jobId: string; engineId: string };

const JOB_FIELDS = `job_id, user_id, engine_id, engine_label, payment_status, pricing_snapshot, provider_job_id,
  vendor_account_id, currency, final_price_cents, duration_sec, status, progress, video_url,
  to_jsonb(app_jobs)->>'preview_video_url' AS preview_video_url, to_jsonb(app_jobs)->'keyframe_urls' AS keyframe_urls,
  thumb_url, aspect_ratio, preview_frame, message, to_jsonb(app_jobs)->>'visibility' AS visibility,
  has_audio, render_ids, hero_render_id, created_at, settings_snapshot`;

export async function findFalWebhookJob(
  requestId: string,
  identifiers: WebhookIdentifiers,
  expectedJob?: FalWebhookJobBinding
): Promise<AppJobRow | null> {
  const matchKnownJob = expectedJob ? "AND job_id = $2 AND engine_id = $3 AND provider = 'fal'" : '';
  let [job] = await query<AppJobRow>(
    `SELECT ${JOB_FIELDS} FROM app_jobs
     WHERE provider_job_id = $1 ${matchKnownJob}
     LIMIT 1`,
    expectedJob ? [requestId, expectedJob.jobId, expectedJob.engineId] : [requestId]
  );
  // A verdict read for a known job cannot be reassigned to another row.
  if (job || expectedJob) return job ?? null;

  if (identifiers.jobId) {
    [job] = await query<AppJobRow>(
      `SELECT ${JOB_FIELDS} FROM app_jobs WHERE job_id = $1 LIMIT 1`, [identifiers.jobId]
    );
    if (job) return job;
  }

  if (identifiers.localKey) {
    [job] = await query<AppJobRow>(
      `SELECT ${JOB_FIELDS} FROM app_jobs WHERE local_key = $1 ORDER BY updated_at DESC LIMIT 1`,
      [identifiers.localKey]
    );
    if (job) return job;
  }

  const [logged] = await query<{ job_id: string }>(
    `SELECT job_id FROM fal_queue_log WHERE provider_job_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [requestId]
  );
  if (!logged) return null;
  [job] = await query<AppJobRow>(
    `SELECT ${JOB_FIELDS} FROM app_jobs WHERE job_id = $1 LIMIT 1`, [logged.job_id]
  );
  return job ?? null;
}
