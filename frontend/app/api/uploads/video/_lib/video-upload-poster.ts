import { createUploadVideoThumbnail } from '@/server/upload-thumbnails';

/** Both completion routes already have the validated original in memory. */
export async function prepareVideoUploadPoster(data: Buffer, userId: string): Promise<string | null> {
  try {
    return await createUploadVideoThumbnail({
      data, userId, ownedLibraryPoster: true, signal: AbortSignal.timeout(15_000),
    });
  } catch {
    // A temporary encoder or storage outage must not invalidate an accepted video.
    console.warn('[upload] code=VIDEO_POSTER_UNAVAILABLE');
    return null;
  }
}
