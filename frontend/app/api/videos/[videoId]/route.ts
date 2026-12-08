import { isEditorialOwnedMediaUrl } from '@/lib/media-read-access';
import { applyOutputsToJobPayload, listJobOutputsByJobIds } from '@/server/media-library/job-outputs';
import { projectOwnedJobVideoReadAccess } from '@/server/media-library/job-video-read-access';
import { isUserAdmin } from '@/server/admin';
import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseConfigured } from '@/lib/db';
import { ensureBillingSchema } from '@/lib/schema';
import { getVideoById, getPersonalVideoById, updateVideoIndexableForUser } from '@/server/videos';
import { getRouteAuthContext } from '@/lib/supabase-ssr';
import { canReadVideo } from './_lib/video-read-access';
import { loadPublicKeyframeRecipeForVideo } from '@/server/model-keyframe-demo';
import { isHappyWanGalleryReviewId, isHappyWanGalleryReviewTextRemix } from '@/lib/happywan-gallery-review-paths';

function privateJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

async function readReviewSource(request: NextRequest, videoId: string) {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };
  const missing = () => NextResponse.json({ ok: false, error: 'Not found' }, { status: 404, headers });
  if (!isHappyWanGalleryReviewTextRemix(new URL(request.url).searchParams)) return missing();
  try {
    if (!(await getRouteAuthContext(request)).userId) return missing();
    const { readHappyWanReviewWorkspaceSource } = await import('@/server/happywan-gallery-review-watch');
    const video = await readHappyWanReviewWorkspaceSource(videoId, request);
    return video ? NextResponse.json({ ok: true, video }, { headers }) : missing();
  } catch {
    return NextResponse.json({ ok: false, error: 'Video unavailable' }, { status: 503, headers });
  }
}

type RouteParams = {
  params: Promise<{
    videoId: string;
  }>;
};

export async function GET(_req: NextRequest, props: RouteParams) {
  const params = await props.params;
  if (!isDatabaseConfigured()) {
    return privateJson({ ok: false, error: 'Database unavailable' }, 503);
  }

  const { videoId } = params;
  if (!videoId) {
    return privateJson({ ok: false, error: 'Missing video id' }, 400);
  }
  if (isHappyWanGalleryReviewId(videoId)) return readReviewSource(_req, videoId);

  try {
    let video = await getVideoById(videoId);
    const viewerId = video?.visibility === 'public' && !isEditorialOwnedMediaUrl(video.videoUrl) ? null : (await getRouteAuthContext(_req)).userId;
    const adminCopy = Boolean(video?.recreationSnapshot && viewerId && await isUserAdmin(viewerId));
    if (!video || (video.recreationSnapshot && video.visibility === 'private' && !adminCopy)) {
      // Retiring a site publication must not remove its owner's personal reuse link,
      // nor resurrect a once-public personal source for other viewers.
      const personal = viewerId ? await getPersonalVideoById(videoId) : null;
      video = personal?.userId === viewerId ? personal : null;
    }
    if (!video || (!adminCopy && !canReadVideo(video, viewerId))) {
      return privateJson({ ok: false, error: 'Not found' }, 404);
    }
    if (isEditorialOwnedMediaUrl(video.videoUrl)) {
      if (!viewerId || viewerId !== video.userId) return privateJson({ ok: false, error: 'Not found' }, 404);
      const outputMap = await listJobOutputsByJobIds([video.id], { userId: viewerId, ensureSchema: false });
      const outputs = outputMap.get(video.id);
      const { jobId, ...projected } = applyOutputsToJobPayload({
        ...video, jobId: video.id, playbackVideoUrl: undefined as string | undefined, lastFrameUrl: undefined as string | undefined,
      }, outputs);
      const mediaReadAccess = await projectOwnedJobVideoReadAccess(viewerId, { ...projected, jobId }, outputs);
      return privateJson({ ok: true, video: { ...projected, mediaReadAccess } });
    }
    const keyframeRecipe = !video.recreationSnapshot && video.visibility === 'public'
      ? await loadPublicKeyframeRecipeForVideo(video.id, video.engineId) : null;
    return privateJson({ ok: true, video: keyframeRecipe ? { ...video, keyframeRecipe } : video });
  } catch (error) {
    console.error('[api/videos/:id] failed', error);
    return privateJson({ ok: false, error: 'Server error' }, 500);
  }
}

export async function PATCH(req: NextRequest, props: RouteParams) {
  const params = await props.params;
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: false, error: 'Database unavailable' }, { status: 503 });
  }

  const { videoId } = params;
  if (!videoId) {
    return NextResponse.json({ ok: false, error: 'Missing video id' }, { status: 400 });
  }

  const { userId } = await getRouteAuthContext(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    body = undefined;
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ ok: false, error: 'Invalid payload' }, { status: 400 });
  }

  const { indexable } = body as { indexable?: unknown };
  if (typeof indexable !== 'boolean') {
    return NextResponse.json({ ok: false, error: 'Invalid indexing flag' }, { status: 400 });
  }

  try {
    await ensureBillingSchema();
    const updated = await updateVideoIndexableForUser(videoId, userId, indexable);
    if (!updated) {
      return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
    }
    const video = await getPersonalVideoById(videoId);
    return NextResponse.json({ ok: true, indexable, video });
  } catch (error) {
    console.error('[api/videos/:id] failed to update indexing', error);
    return NextResponse.json({ ok: false, error: 'Server error' }, { status: 500 });
  }
}
