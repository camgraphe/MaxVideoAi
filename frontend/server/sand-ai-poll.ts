import { terminalGenerationFailureCode } from '@/lib/video-failure-codes';
import { generationIssues } from '@/lib/generation-issue-guidance';
import { Readable } from 'node:stream';
import { query, withDbTransaction } from '@/lib/db';
import { readGeneratedVideoFacts, type GeneratedVideoFacts } from '@/lib/generated-video-media-facts';
import { MAGI_2_ID, MAGI_2_SUPPLIER_CENTS_PER_SECOND } from '@/lib/magi-2';
import { withWalletFailureSettlement } from './fal-webhook-refunds';
import { claimGenerationPoll } from './generation-poll-state';
import { mapLegacyJobRowToOutputs } from './media-library-records';
import { persistAvailableJobOutputs } from './media-library/job-outputs';
import { promoteCompletedMcpJobOutputs } from './media-library/mcp-output-assets';
import { isOwnedPrivateVideoOutput } from './owned-private-video-output';
import {
  buildNextProviderVideoCopyState, getProviderVideoCopyState, isProviderVideoCopyRetryDue, shouldRetryProviderVideoCopy,
} from './provider-output-policy';
import { copyProviderVideoOriginal } from './provider-video-original-copy';
import { headerValue, openPublicHttpsResponse } from './public-media-transport';
import { ensureJobThumbnail } from './thumbnails';
import { generateAndPersistJobKeyframes } from './video-keyframes';
import { generateAndPersistJobPreviewVideo } from './video-preview';
import { findProviderAttemptForJob, markProviderAttemptFailed, markProviderAttemptFinished } from '@/server/video-providers/provider-attempts';
import { getSandAiAdapter, SAND_AI_PROVIDER } from '@/server/video-providers/sand-ai';
import type { NormalizedVideoProviderTask } from '@/server/video-providers/types';

const active = ['pending', 'queued', 'running', 'processing', 'in_progress'];
const pollable = [...active, 'provider_polling_stalled'];
const stalledMessage = 'This render needs manual review before retrying or refunding.';
const copyMessage = 'The video is ready. Preparing it for download.';
const copyWindowMs = 60 * 60_000;
const pollWindowMs = 24 * 60 * 60_000;

type PendingJob = {
  job_id: string;
  user_id: string | null;
  engine_label: string;
  provider_job_id: string;
  duration_sec: number;
  aspect_ratio: string | null;
  has_audio: boolean | null;
  thumb_url: string | null;
  keyframe_urls: unknown;
  settings_snapshot: Record<string, unknown> | null;
  created_at: string;
};

function fallbackFacts(job: PendingJob) {
  const snapshot = job.settings_snapshot?.sandAiOutput;
  if (!snapshot || typeof snapshot !== 'object') return null;
  const { taskId, videoUrl, facts } = snapshot as { taskId?: string; videoUrl?: string; facts?: unknown };
  if (taskId !== job.provider_job_id || !videoUrl || !isOwnedPrivateVideoOutput(videoUrl, job.user_id)) return null;
  return { videoUrl, facts: readGeneratedVideoFacts(facts, videoUrl) };
}

async function copySandOutput(job: PendingJob, source: string) {
  const external = await openPublicHttpsResponse(source, undefined, { signal: AbortSignal.timeout(85_000) });
  try {
    if (external.statusCode !== 200) throw new Error('Sand AI output download failed.');
    const length = headerValue(external.headers, 'content-length');
    const body = Readable.toWeb(Readable.from(external.body)) as ReadableStream<Uint8Array>;
    let facts: GeneratedVideoFacts | null = null;
    const videoUrl = await copyProviderVideoOriginal(new Response(body, {
      headers: length ? { 'content-length': length } : undefined,
    }), {
      jobId: job.job_id, userId: job.user_id, ownedPrivateOutput: true,
      onVideoMediaFacts: (measured) => { facts = measured; },
      onUploadStart: () => AbortSignal.timeout(35_000),
    });
    const output = { taskId: job.provider_job_id, videoUrl, facts };
    const saved = await query(`UPDATE app_jobs SET settings_snapshot=COALESCE(settings_snapshot,'{}'::jsonb)||$2::jsonb
      WHERE job_id=$1 AND provider=$3 AND provider_job_id=$4 AND status=ANY($5::text[]) RETURNING job_id`,
    [job.job_id, JSON.stringify({ sandAiOutput: output }), SAND_AI_PROVIDER, job.provider_job_id, pollable]);
    return saved.length ? output : null;
  } finally {
    external.cancel?.();
  }
}

async function fail(job: PendingJob, code: string | null, message: string, origin: string) {
  const failureCode = terminalGenerationFailureCode(code);
  return withWalletFailureSettlement(job.job_id, {
    engineLabel: job.engine_label, providerJobId: job.provider_job_id, failureMessage: message, failureOrigin: origin,
  }, async (executor) => {
    const rows = await executor.query(`UPDATE app_jobs SET status='failed',progress=0,message=$2,provisional=FALSE,updated_at=NOW(),
      settings_snapshot=CASE WHEN $6::text IS NULL THEN settings_snapshot ELSE
        jsonb_set(COALESCE(settings_snapshot,'{}'::jsonb),'{providerFailure}',jsonb_build_object('failureCode',$6::text)) END
      WHERE job_id=$1 AND provider=$3 AND provider_job_id=$4 AND status=ANY($5::text[]) RETURNING job_id`,
    [job.job_id, message, SAND_AI_PROVIDER, job.provider_job_id, pollable, failureCode]);
    if (!rows.length) return false;
    const attempt = await findProviderAttemptForJob({ publicJobId: job.job_id, provider: SAND_AI_PROVIDER, providerJobId: job.provider_job_id, queryFn: executor.query });
    if (attempt) await markProviderAttemptFailed({ attemptId: attempt.id, errorCode: code, errorClass: origin, queryFn: executor.query });
    return true;
  });
}

async function complete(job: PendingJob, output: NonNullable<ReturnType<typeof fallbackFacts>>) {
  const { videoUrl, facts } = output;
  const thumb = await ensureJobThumbnail({ jobId: job.job_id, userId: job.user_id, videoUrl,
    aspectRatio: job.aspect_ratio, existingThumbUrl: job.thumb_url }).catch(() => null) ?? job.thumb_url;
  const cost = job.duration_sec * MAGI_2_SUPPLIER_CENTS_PER_SECOND / 100;
  const outputs = await withDbTransaction(async (executor) => {
    const rows = await executor.query(`UPDATE app_jobs SET status='completed',progress=100,message=NULL,provisional=FALSE,
      video_url=$2,thumb_url=$3,preview_frame=$3,has_audio=$4,cost_breakdown_usd=$5::jsonb,updated_at=NOW()
      WHERE job_id=$1 AND provider=$6 AND provider_job_id=$7 AND status=ANY($8::text[]) RETURNING job_id`,
    [job.job_id, videoUrl, thumb, facts?.hasAudio ?? job.has_audio, JSON.stringify({ provider: SAND_AI_PROVIDER, provider_model: MAGI_2_ID,
      provider_cost_usd: cost, vendor_cost_usd: cost, provider_cost_source: 'sand_ai_public_standard', duration_sec: job.duration_sec }),
      SAND_AI_PROVIDER, job.provider_job_id, pollable]);
    if (!rows.length) return [];
    const outputRows = await persistAvailableJobOutputs(mapLegacyJobRowToOutputs({
      job_id: job.job_id, user_id: job.user_id, surface: 'video', video_url: videoUrl,
      video_media_facts: facts, thumb_url: thumb, preview_frame: thumb, duration_sec: job.duration_sec, status: 'completed',
    }), { executor });
    if (!outputRows.length) throw new Error('MAGI-2 output was not persisted in the library.');
    const attempt = await findProviderAttemptForJob({ publicJobId: job.job_id, provider: SAND_AI_PROVIDER, providerJobId: job.provider_job_id, queryFn: executor.query });
    if (attempt) await markProviderAttemptFinished({ attemptId: attempt.id, status: 'completed', providerCostUsd: cost, queryFn: executor.query });
    return outputRows;
  });
  if (!outputs.length) return false;
  await Promise.allSettled([
    promoteCompletedMcpJobOutputs(outputs),
    generateAndPersistJobPreviewVideo({ jobId: job.job_id, userId: job.user_id, videoUrl }),
    generateAndPersistJobKeyframes({
      jobId: job.job_id, userId: job.user_id, videoUrl, durationSec: facts?.durationSec ?? job.duration_sec,
      existingKeyframeUrls: job.keyframe_urls,
    }),
  ]);
  return true;
}

async function handleTask(job: PendingJob, task: NormalizedVideoProviderTask) {
  if (task.status === 'failed') return fail(job, task.errorCode ?? null, task.message ?? generationIssues.unspecified.en, 'provider_terminal_failure');
  if (task.status !== 'completed') {
    const tooOld = Date.now() - new Date(job.created_at).getTime() > pollWindowMs;
    const status = tooOld ? 'provider_polling_stalled' : task.status;
    await query(`UPDATE app_jobs SET status=$2,progress=GREATEST(COALESCE(progress,0),$3),message=$4,updated_at=NOW()
      WHERE job_id=$1 AND provider=$5 AND provider_job_id=$6 AND status=ANY($7::text[])`,
    [job.job_id, status, task.status === 'queued' ? 10 : 55, tooOld ? stalledMessage : null,
      SAND_AI_PROVIDER, job.provider_job_id, active]);
    return true;
  }

  const current = getProviderVideoCopyState(job.settings_snapshot);
  if (!isProviderVideoCopyRetryDue(current)) return false;
  let output;
  try {
    if (!task.videoUrl) throw new Error('Sand AI returned no video link.');
    output = await copySandOutput(job, task.videoUrl);
  } catch {
    const state = buildNextProviderVideoCopyState(job.settings_snapshot, { providerStatus: task.rawStatus, reason: 'sand_ai_output_unavailable' });
    if (!shouldRetryProviderVideoCopy({ state, createdAt: state.firstFailedAt ?? new Date().toISOString(), copyWindowMs })) {
      return fail(job, 'MAGI_OUTPUT_UNAVAILABLE', 'The MAGI-2 video could not be retrieved.', 'provider_output_unavailable');
    }
    await query(`UPDATE app_jobs SET progress=GREATEST(COALESCE(progress,0),90),message=$2,updated_at=NOW(),
      settings_snapshot=COALESCE(settings_snapshot,'{}'::jsonb)||$3::jsonb
      WHERE job_id=$1 AND provider=$4 AND provider_job_id=$5 AND status=ANY($6::text[])`,
    [job.job_id, copyMessage, JSON.stringify({ providerVideoCopy: state }), SAND_AI_PROVIDER, job.provider_job_id, pollable]);
    return true;
  }
  return output ? complete(job, output) : false;
}

/** Accepted jobs can settle after new Sand AI purchases have been disabled. */
export async function runSandAiPoll({ jobId }: { jobId?: string } = {}) {
  if (!process.env.SAND_API_KEY?.trim()) return { ok: true, checked: 0, updates: 0, enabled: false };
  const jobs = await query<PendingJob>(`
    SELECT j.job_id,j.user_id,j.engine_label,COALESCE(j.provider_job_id,a.provider_job_id) AS provider_job_id,
      j.duration_sec,j.aspect_ratio,j.has_audio,j.thumb_url,j.keyframe_urls,j.settings_snapshot,j.created_at
    FROM app_jobs j LEFT JOIN provider_attempts a ON a.job_id=j.id AND a.attempt_index=1 AND a.provider=$1
    WHERE j.provider=$1 AND j.engine_id=$2 AND j.status=ANY($3::text[])
      AND COALESCE(j.provider_job_id,a.provider_job_id) IS NOT NULL AND ($4::text IS NULL OR j.job_id=$4)
      AND (j.status<>'provider_polling_stalled' OR j.created_at > NOW()-INTERVAL '24 hours' OR $4::text IS NOT NULL)
    ORDER BY j.updated_at ASC LIMIT 5`, [SAND_AI_PROVIDER, MAGI_2_ID, pollable, jobId ?? null]);

  const adapter = getSandAiAdapter();
  const results = await Promise.all(jobs.map(async (job) => {
    const claim = await claimGenerationPoll(job.job_id, query, { leaseDurationMs: 180_000 });
    if (!claim) return false;
    try {
      await query(`UPDATE app_jobs SET provider_job_id=$2,provisional=FALSE
        WHERE job_id=$1 AND provider=$3 AND provider_job_id IS NULL AND status=ANY($4::text[])`,
      [job.job_id, job.provider_job_id, SAND_AI_PROVIDER, pollable]);
      const output = fallbackFacts(job);
      if (output) return await complete(job, output);
      const task = await adapter.poll({ providerJobId: job.provider_job_id, engineId: MAGI_2_ID });
      await claim.checked();
      return await handleTask(job, task);
    } catch (error) {
      // Upstream rate limits and transport failures leave the accepted job eligible for the next poll.
      const failure = adapter.normalizeError(error);
      console.warn('[sand-ai-poll] retryable', { jobId: job.job_id, code: failure.code, status: failure.status });
      if (Date.now() - new Date(job.created_at).getTime() > pollWindowMs) {
        const rows = await query(`UPDATE app_jobs SET status='provider_polling_stalled',message=$2,updated_at=NOW()
          WHERE job_id=$1 AND provider=$3 AND provider_job_id=$4 AND status=ANY($5::text[]) RETURNING job_id`,
        [job.job_id, stalledMessage, SAND_AI_PROVIDER, job.provider_job_id, active]);
        return rows.length > 0;
      }
      return false;
    } finally {
      await claim.release();
    }
  }));
  return { ok: true, checked: jobs.length, updates: results.filter(Boolean).length, enabled: true };
}
