import { createHash } from 'node:crypto';
import { buildObjectKey, buildPublicStorageUrl, getStorageObjectMetadata, StorageUploadError, uploadFilePath } from './storage';

type OutputOwner = { jobId: string; userId?: string | null };

function outputIdentity({ jobId, userId }: OutputOwner) {
  if (!userId?.trim() || !jobId.trim()) throw new Error('Recovered output requires a job and its owner.');
  const owner = createHash('sha256').update(userId).digest('hex').slice(0, 32);
  const identity = createHash('sha256').update(JSON.stringify(['wan-recovered-original-v1', userId, jobId])).digest('hex');
  return { identity, key: buildObjectKey({
    prefix: 'renders/by-content', userId: owner, leafName: `wan-recovered-${identity}.mp4`,
  }) };
}

/** Reuse the winner only when the exact owned key has the identity stamped by our conditional PUT. */
export async function existingWanRecoveredVideo(owner: OutputOwner): Promise<string | null> {
  const { identity, key } = outputIdentity(owner);
  let head;
  try { head = await getStorageObjectMetadata(key, undefined, true); }
  catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    // S3 can return 403 on a missing key when the identity lacks ListBucket.
    if (status === 404 || status === 403) return null;
    throw error;
  }
  if (head.metadata?.['wan-recovery-id'] !== identity || head.mime !== 'video/mp4' || !head.size || head.size < 1) {
    throw new Error('Unexpected object at the recovered video key.');
  }
  return buildPublicStorageUrl(key);
}

export async function storeWanRecoveredVideo(owner: OutputOwner, path: string, sizeBytes: number): Promise<{url: string; created: boolean}> {
  const { key, identity } = outputIdentity(owner);
  try {
    const upload = await uploadFilePath({ path, sizeBytes, mime: 'video/mp4', cacheControl: 'public, max-age=5184000, immutable' },
      { key, metadata: { 'wan-recovery-id': identity } });
    return { url: upload.url, created: true };
  } catch (error) {
    if (!(error instanceof StorageUploadError) || error.context.code !== 'precondition-conflict' || error.context.key !== key) throw error;
    const existing = await existingWanRecoveredVideo(owner);
    if (!existing) throw error;
    return { url: existing, created: false };
  }
}
