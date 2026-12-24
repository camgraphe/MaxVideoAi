import { recoverStoryboardPatch } from './storyboard-panel-patch';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { isGptImage25EngineId } from '@/lib/image/gptImage2';
import { gpt25NeedsFullHDDelivery } from './openai-image-25';
import { query } from '@/lib/db';
import { normalizeMediaUrl } from '@/lib/media';
import { uploadImageToStorage } from '@/server/storage';
import { createImageThumbnailBatch, prepareImageRenditions } from '@/server/image-thumbnails';
import type { GeneratedImage } from '@/types/image-generation';
import { persistCompletedImageGeneration } from './image-generation-completion';
import { OPENAI_IMAGE_JOB_PAYMENT_SQL, OPENAI_IMAGE_RECEIPT_PAYMENT_SQL, type OpenAIImageResultRow } from './openai-image-result-store';

export type OpenAIImageRecoveryDependencies = {
  queryFn?: typeof query;
  readOriginalFn?: typeof import('@/server/storage').getStorageObjectBuffer;
  ownedKeyFn?: typeof import('@/server/storage').ownedMediaStorageKeyForUrl;
  uploadFn?: (params: Parameters<typeof uploadImageToStorage>[0]) => Promise<{ url: string; width?: number | null; height?: number | null; mime: string }>;
  thumbnailsFn?: typeof createImageThumbnailBatch;
  renditionsFn?: typeof prepareImageRenditions;
  completeFn?: (params: Parameters<typeof persistCompletedImageGeneration>[0]) => Promise<{ heroThumb: string | null }>;
};

/** Keep the original in the private receipt until the exact customer image is stored. */
export async function openAIImageDeliveryBytes(original: OpenAIImageResultRow['images'][number],
  context: Pick<OpenAIImageResultRow['completion_context'], 'engineId' | 'resolution'>) {
  const data = Buffer.from(original.base64, 'base64');
  if (!isGptImage25EngineId(context.engineId) || !context.resolution || !gpt25NeedsFullHDDelivery(context.resolution)) return data;
  const source = sharp(data, { limitInputPixels: 8_294_400 });
  const {width, height} = await source.metadata();
  if (width === 1920 && height === 1080) return data;
  if (width !== 2048 || height !== 1152) throw new Error('Unexpected OpenAI image dimensions for Full HD delivery.');
  const resized = source.resize(1920, 1080, { fit: 'inside' });
  if (original.mimeType === 'image/jpeg') return resized.jpeg({ quality: 95 }).toBuffer();
  if (original.mimeType === 'image/webp') return resized.webp({ lossless: true }).toBuffer();
  return resized.png().toBuffer();
}

/** Storage/completion only. No live model admission, quote, debit or provider client. */
export async function recoverOpenAIImageResult(jobId: string, userId: string, deps: OpenAIImageRecoveryDependencies = {}): Promise<{ images: GeneratedImage[]; heroThumb: string | null } | null> {
  const execute = deps.queryFn ?? query;
  const lease = randomUUID();
  const [receipt] = await execute<OpenAIImageResultRow>(`UPDATE app_openai_image_results r
    SET lease_token=$3, lease_expires_at=NOW()+INTERVAL '10 minutes', updated_at=NOW()
    WHERE r.job_id=$1 AND r.user_id=$2 AND r.state='received'
      AND (r.lease_expires_at IS NULL OR r.lease_expires_at<NOW())
      AND EXISTS(SELECT 1 FROM app_jobs j WHERE j.job_id=r.job_id AND j.user_id=r.user_id
        AND j.status NOT IN ('completed','failed')
        AND ${OPENAI_IMAGE_JOB_PAYMENT_SQL} = ${OPENAI_IMAGE_RECEIPT_PAYMENT_SQL})
    RETURNING r.job_id,r.user_id,r.provider_request_id,r.completion_context,r.images,r.response_complete,r.stored_images`, [jobId, userId, lease]);
  if (!receipt) return null;
  const stored = [...receipt.stored_images];
  const patch = receipt.completion_context.storyboardPatch;
  let patched: Buffer | undefined;
  const deliveryBytes = async (original: OpenAIImageResultRow['images'][number]) => {
    if (patched) return patched;
    const bytes = await openAIImageDeliveryBytes(original, receipt.completion_context);
    if (!patch) return bytes;
    if (receipt.completion_context.jobSurface !== 'storyboard' || original.mimeType !== 'image/png' ||
        receipt.completion_context.numImages !== 1 || receipt.images.length !== 1) throw new Error('Invalid storyboard delivery.');
    patched = await recoverStoryboardPatch(userId, patch, bytes, deps);
    return patched;
  };
  const checkpoint = async () => {
    const rows = await execute(`UPDATE app_openai_image_results SET stored_images=$4::jsonb,
      lease_expires_at=NOW()+INTERVAL '10 minutes',updated_at=NOW()
      WHERE job_id=$1 AND user_id=$2 AND lease_token=$3 RETURNING job_id`, [jobId, userId, lease, JSON.stringify(stored)]);
    if (!rows.length) throw new Error('OpenAI output recovery lease was lost');
  };
  try {
    for (const original of receipt.images) {
      if (stored.some(entry => entry.index === original.index)) continue;
      const data = await deliveryBytes(original);
      const upload = await (deps.uploadFn ?? uploadImageToStorage)({ data, mime: original.mimeType,
        userId, prefix: 'renders/images', fileName: `${jobId}-${original.index + 1}.${original.mimeType === 'image/jpeg' ? 'jpg' : original.mimeType.split('/')[1]}` });
      stored.push({ index: original.index, image: { url: normalizeMediaUrl(upload.url) ?? upload.url, width: upload.width, height: upload.height, mimeType: upload.mime } });
      await checkpoint();
    }
    if (!receipt.response_complete || stored.length !== receipt.completion_context.numImages) {
      // One statement makes the private receipt and public job agree. Reuse the
      // established manual-review state; keep payment and partial originals.
      await execute(`WITH review AS (
        UPDATE app_openai_image_results SET state='needs_review',lease_token=NULL,lease_expires_at=NULL,updated_at=NOW()
        WHERE job_id=$1 AND user_id=$2 AND state='received' AND lease_token=$3 AND lease_expires_at>NOW()
        RETURNING job_id,completion_context
      ) UPDATE app_jobs j SET status='provider_polling_stalled',provider='openai_images_direct',
        provider_job_id=COALESCE($4,j.provider_job_id),message=$5,updated_at=NOW()
        FROM review r WHERE j.job_id=r.job_id AND j.user_id=$2
          AND j.status NOT IN ('completed','failed')
          AND ${OPENAI_IMAGE_JOB_PAYMENT_SQL} = ${OPENAI_IMAGE_RECEIPT_PAYMENT_SQL}`, [jobId, userId, lease, receipt.provider_request_id,
        `This image batch needs manual review (${stored.length} validated, ${receipt.completion_context.numImages} requested). The received originals are preserved. Contact MaxVideoAI support with this job ID; do not submit it again.`]);
      return null;
    }
    const ordered = stored.sort((a, b) => a.index - b.index).map(entry => entry.image);
    const prepare = deps.renditionsFn ?? (deps.thumbnailsFn ? undefined : prepareImageRenditions);
    if (prepare) {
      for (const entry of stored) {
        if (entry.image.imageDisplay) continue;
        const original = receipt.images.find(image => image.index === entry.index);
        if (!original) continue;
        // A restored receipt must derive previews from the same corrected pixels as the download.
        const data = patch ? await deliveryBytes(original) : Buffer.from(original.base64, 'base64');
        const facts = await prepare({ data, imageUrl: entry.image.url,
          jobId, userId, index: entry.index, ...(entry.image.thumbUrl ? { thumbUrl: entry.image.thumbUrl } : {}) }).catch(() => ({}));
        Object.assign(entry.image, facts);
        await checkpoint();
      }
    }
    const thumbs = prepare ? ordered.map(image => image.thumbUrl ?? null)
      : await (deps.thumbnailsFn ?? createImageThumbnailBatch)({ jobId, userId, imageUrls: ordered.map(image => image.url) });
    await checkpoint();
    const images = ordered.map((image, index) => ({ ...image, thumbUrl: thumbs[index] ?? null }));
    const { heroThumb } = await (deps.completeFn ?? persistCompletedImageGeneration)({ ...receipt.completion_context, images, openAIRecoveryLease: lease });
    // Only the shared completion owner publishes render_ids. Clearing private
    // bytes is cleanup: a failed cleanup cannot regress an already completed job.
    await execute(`UPDATE app_openai_image_results SET state='completed',images='[]'::jsonb,
      lease_token=NULL,lease_expires_at=NULL,updated_at=NOW() WHERE job_id=$1 AND user_id=$2 AND lease_token=$3`, [jobId, userId, lease])
      .catch(() => console.warn('[images] OpenAI receipt cleanup deferred', { jobId }));
    return { images, heroThumb };
  } catch (error) {
    await execute(`UPDATE app_openai_image_results SET lease_token=NULL,lease_expires_at=NULL,updated_at=NOW()
      WHERE job_id=$1 AND user_id=$2 AND lease_token=$3`, [jobId, userId, lease]).catch(() => undefined);
    throw error;
  }
}

export async function runOpenAIImageOutputRecovery(deps: OpenAIImageRecoveryDependencies = {}): Promise<{ recovered: number; deferred: number }> {
  const execute = deps.queryFn ?? query;
  // Complete a cleanup interrupted after the job became durable and terminal.
  await execute(`UPDATE app_openai_image_results r SET state='completed',images='[]'::jsonb,lease_token=NULL,lease_expires_at=NULL,updated_at=NOW()
    FROM app_jobs j WHERE r.job_id=j.job_id AND r.user_id=j.user_id AND j.status='completed' AND r.state='received'`);
  const candidates = await execute<{ job_id: string; user_id: string }>(`SELECT r.job_id,r.user_id
    FROM app_openai_image_results r JOIN app_jobs j ON j.job_id=r.job_id AND j.user_id=r.user_id
    WHERE r.state='received' AND (r.lease_expires_at IS NULL OR r.lease_expires_at<NOW())
      AND j.status NOT IN ('completed','failed')
      AND ${OPENAI_IMAGE_JOB_PAYMENT_SQL} = ${OPENAI_IMAGE_RECEIPT_PAYMENT_SQL}
    ORDER BY r.updated_at LIMIT 5`);
  let recovered = 0, deferred = 0;
  for (const row of candidates) {
    try { if (await recoverOpenAIImageResult(row.job_id, row.user_id, deps)) recovered++; else deferred++; }
    catch { deferred++; console.warn('[images] OpenAI output recovery deferred', { jobId: row.job_id }); }
  }
  return { recovered, deferred };
}
