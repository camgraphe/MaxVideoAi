import { withDbTransaction } from '@/lib/db';
import { buildStoredImageRenderEntries, type ImageRenderEntry } from '@/lib/image-renders';
import { ensureReusableAsset, mapLegacyJobRowToOutputs } from '@/server/media-library';
import { persistAvailableJobOutputs } from '@/server/media-library/job-outputs';
import { BACKGROUND_REMOVAL_PLACEHOLDER_THUMB, BACKGROUND_REMOVAL_SURFACE } from './background-removal-request-utils';

type SavedFile = ImageRenderEntry & { durationSec?: number | null };

/** The accessible output and its paid job must commit together. Library
 * promotion can be retried from that exact output if it fails afterwards. */
export async function completeBackgroundRemoval(params: {
  userId: string; jobId: string; providerJobId: string | null;
  output: SavedFile; providerCostUsd: number | null; metadata: Record<string, unknown>;
}, promote: (input: Parameters<typeof ensureReusableAsset>[0]) => Promise<{ publicId: string | null }> = ensureReusableAsset) {
  const { userId, jobId, providerJobId, output, metadata } = params;
  const image = output.mimeType?.startsWith('image/') === true;
  const renders = image ? buildStoredImageRenderEntries([output]) : null;
  const thumb = output.thumbUrl ?? (image ? output.url : BACKGROUND_REMOVAL_PLACEHOLDER_THUMB);
  const surface = BACKGROUND_REMOVAL_SURFACE;
  const record = await withDbTransaction(async (executor) => {
    const rows = await executor.query(
      `UPDATE app_jobs SET status = 'completed', progress = 100, message = NULL, provisional = FALSE,
           thumb_url = $3, preview_frame = $3, video_url = $4, provider_job_id = $5,
           render_ids = $6::jsonb, hero_render_id = $7, cost_breakdown_usd = $8::jsonb, updated_at = NOW()
       WHERE job_id = $1 AND user_id = $2 AND surface = 'background-removal'
         AND payment_status = 'paid_wallet' AND status = 'pending' AND provisional = TRUE
       RETURNING job_id`,
      [jobId, userId, thumb, image ? null : output.url, providerJobId, renders ? JSON.stringify(renders) : null,
        image ? output.url : null, JSON.stringify({ providerCostUsd: params.providerCostUsd })]
    );
    if (!rows.length) throw new Error('Background removal job is unavailable.');
    const outputs = mapLegacyJobRowToOutputs({
      job_id: jobId, user_id: userId, surface, video_url: image ? null : output.url,
      video_width: output.width, video_height: output.height, thumb_url: thumb, preview_frame: thumb,
      render_ids: renders, duration_sec: output.durationSec, status: 'completed',
    }).map(entry => ({ ...entry, mimeType: output.mimeType ?? entry.mimeType, metadata: { ...entry.metadata, ...metadata } }));
    const saved = await persistAvailableJobOutputs(outputs, { executor });
    if (saved.length !== 1) throw new Error('Could not save this cutout.');
    return saved[0];
  });
  const asset = await promote({
    userId, url: record.url, kind: record.kind, source: surface,
    sourceJobId: jobId, sourceOutputId: record.id,
    mimeType: record.mimeType, width: record.width, height: record.height, durationSec: record.durationSec,
    thumbUrl: record.thumbUrl, previewUrl: record.previewUrl, metadata: record.metadata,
    allowRemoteThumbnailFallback: false,
  }).catch(() => {
    console.warn('[tools/background-removal] library promotion pending', { jobId });
    return null;
  });
  return { outputId: record.id, assetId: asset?.publicId ?? null };
}
