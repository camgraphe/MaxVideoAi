import { isEditorialOwnedMediaUrl } from '@/lib/media-read-access';

type VideoVisibility = { visibility: string; userId: string | null; videoUrl?: string };

/** Indexability is a search preference; it does not make a public share private. */
export function canReadVideo(video: VideoVisibility, viewerId: string | null): boolean {
  return (video.visibility === 'public' && !isEditorialOwnedMediaUrl(video.videoUrl)) || Boolean(viewerId && video.userId === viewerId);
}
