import type { GenerationStatusRecord, mapGenerationStatusRecordToWeb } from '@/server/generations/generation-status';
import { listJobOutputsByJobIds, upsertLegacyJobOutputs } from '@/server/media-library';
import type { JobOutputRecord } from '@/server/media-library-records';
import { projectOwnedJobVideoReadAccess } from '@/server/media-library/job-video-read-access';
import { isOwnedPrivateVideoOutput } from '@/server/owned-private-video-output';

export async function readOrRepairJobDetailOutputs(job: GenerationStatusRecord, outputs?: JobOutputRecord[]) {
  if (outputs) return outputs;
  await upsertLegacyJobOutputs({
    job_id: job.job_id,
    user_id: job.user_id,
    surface: job.surface,
    video_url: job.video_url,
    audio_url: job.audio_url,
    thumb_url: job.thumb_url,
    preview_frame: job.preview_frame,
    preview_video_url: job.preview_video_url,
    render_ids: job.render_ids,
    duration_sec: job.duration_sec,
    status: job.status,
  });
  return (await listJobOutputsByJobIds([job.job_id], { ensureSchema: false })).get(job.job_id);
}

export async function withJobDetailReadAccess(
  userId: string,
  result: ReturnType<typeof mapGenerationStatusRecordToWeb>,
  currentOutputs?: JobOutputRecord[],
) {
  if (!isOwnedPrivateVideoOutput(result.videoUrl, userId)) return result;
  try {
    const outputs = currentOutputs?.some((output) => output.kind === 'video' && output.url === result.videoUrl)
      ? currentOutputs
      : (await listJobOutputsByJobIds([result.jobId], { ensureSchema: false })).get(result.jobId);
    return { ...result, ...await projectOwnedJobVideoReadAccess(userId, result, outputs) };
  } catch {
    console.warn('[api/jobs] private output read deferred', { jobId: result.jobId });
    return result;
  }
}
