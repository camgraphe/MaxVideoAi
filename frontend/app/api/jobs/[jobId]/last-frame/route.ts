import { NextRequest } from 'next/server';
import { getRouteAuthContext } from '@/lib/supabase-ssr';
import { visibleGenerationMedia } from '@/server/owned-generation-video';
import { ownedMediaStorageKeyForUrl } from '@/server/storage-read';

export const runtime = 'nodejs';
type Context = {params: Promise<{jobId: string}>};

async function frame(request: NextRequest, {params}: Context) {
  const headers = {'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'};
  const {userId} = await getRouteAuthContext(request);
  if (!userId) return new Response(null, {status: 401, headers});
  const {jobId} = await params;
  if (!jobId || jobId.length > 256) return new Response(null, {status: 404, headers});
  const media = await visibleGenerationMedia(userId, jobId, true);
  const key = media?.surface === 'video' && ownedMediaStorageKeyForUrl({userId, url: media.videoUrl});
  if (!key || !key.toLowerCase().endsWith('.mp4')) return new Response(null, {status: 404, headers});
  const mediaHeaders = {...headers, 'Content-Type': 'image/jpeg'};
  if (request.method === 'HEAD') return new Response(null, {headers: mediaHeaders});
  try {
    const {readOwnedLastFrameBytes} = await import('@/server/exact-video-last-frame');
    const bytes = await readOwnedLastFrameBytes(key, request.signal);
    return new Response(new Uint8Array(bytes), {headers: mediaHeaders});
  } catch {
    return new Response(null, {status: 422, headers});
  }
}
export {frame as GET, frame as HEAD};
