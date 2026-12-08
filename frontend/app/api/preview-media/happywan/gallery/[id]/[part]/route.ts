import { canReadHappyWanGalleryReview, findHappyWanReviewClip, type HappyWanReviewPart } from '@/server/happywan-gallery-review';
import { isHappyWanReviewReferencePart } from '@/server/happywan-gallery-review-references';
import { happyWanGalleryReviewError, streamHappyWanGalleryReviewMedia } from '@/server/happywan-gallery-review-stream';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type Context = { params: Promise<{id: string; part: string}> };
const parts: readonly string[] = ['original', 'poster', 'loop'];

async function respond(request: Request, { params }: Context, method: 'GET' | 'HEAD') {
  if (!await canReadHappyWanGalleryReview(request)) return happyWanGalleryReviewError(404);
  const { id, part } = await params;
  const referencePart = isHappyWanReviewReferencePart(part);
  if (!referencePart && !parts.includes(part)) return happyWanGalleryReviewError(404);
  try {
    const clip = await findHappyWanReviewClip(id, { includeRecording: referencePart });
    if (!clip) return happyWanGalleryReviewError(404);
    if (!referencePart) return streamHappyWanGalleryReviewMedia(request, method, clip.assets[part as HappyWanReviewPart]);
    const reference = clip.recording?.references.find(candidate => candidate.part === part);
    return reference ? streamHappyWanGalleryReviewMedia(request, method, { ...reference, kind: 'reference' }) : happyWanGalleryReviewError(404);
  } catch { return happyWanGalleryReviewError(503); }
}

export const GET = (request: Request, context: Context) => respond(request, context, 'GET');
export const HEAD = (request: Request, context: Context) => respond(request, context, 'HEAD');
