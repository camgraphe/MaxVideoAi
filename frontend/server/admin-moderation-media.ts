import { normalizeMediaUrl } from '@/lib/media';
import { mediaDisplayUrl } from '@/lib/media-read-access';
import { createOwnedMediaReadUrl } from '@/server/owned-media-read-access';
import { isOwnedPrivateVideoOutput } from '@/server/owned-private-video-output';

/** The admin gate has already run; sign the stored URL as the job owner, not the reviewer. */
export async function resolveModerationMediaReadUrl(url: string | null | undefined, userId: string | null) {
  if (url && isOwnedPrivateVideoOutput(url, userId)) {
    return createOwnedMediaReadUrl({ url, userId }).catch(() => undefined);
  }
  return mediaDisplayUrl(normalizeMediaUrl(url));
}
