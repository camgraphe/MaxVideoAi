import { voiceHistoryAccess } from '@/server/audio/voice-history-access';
import type { MediaReadAccess } from '@/lib/media-read-access';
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
  const settings = result.settingsSnapshot as {refs?: {voiceSampleUrl?:unknown}} | undefined;
  const sample = settings?.refs?.voiceSampleUrl;
  let detail: typeof result & { voiceSampleAccess?: MediaReadAccess | null } = result;
  if (result.surface === 'audio' && typeof sample === 'string' && sample) {
    const voiceSampleAccess = result.status === 'completed'
      ? await voiceHistoryAccess(userId, result.jobId, sample).catch(() => null) : null;
    detail = { ...result, voiceSampleAccess };
  }
  if (!isOwnedPrivateVideoOutput(result.videoUrl, userId)) return detail;
  try {
    const outputs = currentOutputs?.some((output) => output.kind === 'video' && output.url === result.videoUrl)
      ? currentOutputs
      : (await listJobOutputsByJobIds([result.jobId], { ensureSchema: false })).get(result.jobId);
    return { ...detail, ...await projectOwnedJobVideoReadAccess(userId, result, outputs) };
  } catch {
    console.warn('[api/jobs] private output read deferred', { jobId: result.jobId });
    return detail;
  }
}
