import { canReadHappyWanGalleryReview, findHappyWanReviewClip, type HappyWanReviewPart } from '@/server/happywan-gallery-review';
import { happyWanGalleryReviewError, streamHappyWanGalleryReviewMedia } from '@/server/happywan-gallery-review-stream';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type Context = { params: Promise<{id: string; part: string}> };
const parts: readonly string[] = ['original', 'poster', 'loop'];

async function respond(request: Request, { params }: Context, method: 'GET' | 'HEAD') {
  if (!await canReadHappyWanGalleryReview(request)) return happyWanGalleryReviewError(404);
  const { id, part } = await params;
  if (!parts.includes(part)) return happyWanGalleryReviewError(404);
  try {
    const clip = await findHappyWanReviewClip(id);
    return clip ? streamHappyWanGalleryReviewMedia(request, method, clip.assets[part as HappyWanReviewPart]) : happyWanGalleryReviewError(404);
  } catch { return happyWanGalleryReviewError(503); }
}

export const GET = (request: Request, context: Context) => respond(request, context, 'GET');
export const HEAD = (request: Request, context: Context) => respond(request, context, 'HEAD');
