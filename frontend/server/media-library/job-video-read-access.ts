import { EDITORIAL_OWNED_MEDIA_PREFIX, type JobMediaReadAccess, type MediaReadAccess } from '@/lib/media-read-access';
import type { JobOutputRecord } from '@/server/media-library-records';
import { ownedMediaStorageKeyForUrl } from '@/server/storage-read';
import { createLibraryMediaReadAccess, libraryMediaReadDescriptor, type LibraryReadAsset } from './read-access';

function isOwnedEditorialOutput(userId: string, url?: string | null): boolean {
  if (!url) return false;
  return Boolean(ownedMediaStorageKeyForUrl({ url, userId })?.startsWith(`${EDITORIAL_OWNED_MEDIA_PREFIX}/`));
}

async function projectOutputAccess(userId: string, output: JobOutputRecord): Promise<MediaReadAccess> {
  const { id, kind, url, thumbUrl, previewUrl, metadata } = output;
  const asset: LibraryReadAsset = { id, kind, url, thumbUrl, previewUrl, metadata, source: 'saved_job_output', publicId: null };
  const reference = { type: 'job-output' as const, jobId: output.jobId, outputId: id, kind };
  try {
    return await createLibraryMediaReadAccess(userId, asset, reference);
  } catch {
    // Keep an exact reference so a later display can renew after a transient signing failure.
    return { ...libraryMediaReadDescriptor(userId, asset, reference), readAccessExpiresAt: new Date(0).toISOString() };
  }
}

/** Project read leases only for the exact canonical outputs of an authenticated job. */
export async function projectOwnedJobVideoReadAccess(
  userId: string,
  job: { jobId: string; videoUrl?: string | null; lastFrameUrl?: string | null },
  outputs: readonly JobOutputRecord[] | undefined,
): Promise<JobMediaReadAccess> {
  if (!outputs?.length || !isOwnedEditorialOutput(userId, job.videoUrl)) return {};
  const matches = (output: JobOutputRecord) => output.userId === userId && output.jobId === job.jobId && output.status === 'ready';
  const video = outputs.find((output) => matches(output) && output.kind === 'video' && output.url === job.videoUrl);
  if (!video) return {};
  const frame = isOwnedEditorialOutput(userId, job.lastFrameUrl)
    ? outputs.find((output) => matches(output) && output.kind === 'image' && output.metadata.role === 'last_frame' && output.url === job.lastFrameUrl)
    : undefined;
  const [access, lastFrameReadAccess] = await Promise.all([
    projectOutputAccess(userId, video),
    frame ? projectOutputAccess(userId, frame) : undefined,
  ]);
  return lastFrameReadAccess ? { ...access, lastFrameReadAccess } : access;
}
