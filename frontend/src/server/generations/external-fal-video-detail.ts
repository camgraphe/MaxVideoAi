import { isExternalFalImport } from '@/server/app-job-origin';
import { listJobOutputsByJobIds } from '@/server/media-library';
import { createSignedDownloadUrl, EDITORIAL_OWNED_MEDIA_PREFIX, extractMediaReadKey, isOwnedMediaStorageKey } from '@/server/storage-read';
import { GenerationMediaOwnershipError } from './generation-media-access';
import { mapGenerationStatusRecordToWeb, type GenerationStatusRecord } from '@/server/generations/generation-status';

function importedVideoAssetId(snapshot: unknown): string | undefined {
  const record = snapshot as { externalImport?: { videoAssetId?: unknown } } | null;
  const id = record?.externalImport?.videoAssetId;
  return typeof id === 'string' && /^ma_[a-f0-9]{32}$/u.test(id) ? id : undefined;
}

export function usesOwnedExternalFalVideoDetail(job: GenerationStatusRecord): boolean {
  if (job.surface !== 'video' || !job.video_url || !isExternalFalImport(job.settings_snapshot)) return false;
  const key = extractMediaReadKey(job.video_url);
  // The protected namespace always requires proof, including when a key names a different owner.
  return Boolean(key && (key.startsWith(`${EDITORIAL_OWNED_MEDIA_PREFIX}/`)
    || job.user_id && isOwnedMediaStorageKey({ key, userId: job.user_id })));
}

/** Deliver the preserved original to its owner without entering the legacy repair path. */
export async function buildOwnedExternalFalVideoDetail(userId: string, job: GenerationStatusRecord) {
  const assetId = importedVideoAssetId(job.settings_snapshot);
  if (job.user_id !== userId || job.surface !== 'video' || job.status !== 'completed' || !job.video_url
    || !isExternalFalImport(job.settings_snapshot) || !assetId) throw new GenerationMediaOwnershipError();

  const outputs = await listJobOutputsByJobIds([job.job_id], { userId, ensureSchema: false });
  const output = outputs.get(job.job_id)?.find(item =>
    item.userId === userId && item.kind === 'video' && item.position === 0 && item.status === 'ready'
    && isExternalFalImport(item.metadata) && importedVideoAssetId(item.metadata) === assetId);
  if (!output || (output.storageUrl ?? output.url) !== job.video_url || output.url !== job.video_url) {
    throw new GenerationMediaOwnershipError();
  }

  const detail = mapGenerationStatusRecordToWeb(job, {
    videoUrl: job.video_url, thumbUrl: output.thumbUrl, previewVideoUrl: output.previewUrl,
  });
  const keys = [job.video_url, output.thumbUrl, output.previewUrl, detail.playbackVideoUrl, detail.lastFrameUrl, job.audio_url]
    .map(url => {
      if (!url) return undefined;
      const key = extractMediaReadKey(url);
      if (!key || !isOwnedMediaStorageKey({ key, userId })) throw new GenerationMediaOwnershipError();
      return key;
    });
  if (!keys[0]) throw new GenerationMediaOwnershipError();
  const [videoUrl, thumbUrl, previewVideoUrl, playbackVideoUrl, lastFrameUrl, audioUrl] = await Promise.all(
    keys.map(key => key ? createSignedDownloadUrl(key, { expiresInSeconds: 300 }) : undefined),
  );
  return { ...detail, videoUrl, thumbUrl, previewVideoUrl, playbackVideoUrl, lastFrameUrl, audioUrl };
}
