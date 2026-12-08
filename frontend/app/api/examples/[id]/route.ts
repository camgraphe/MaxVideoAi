import { isHappyWanGalleryReviewId } from '@/lib/happywan-gallery-review-paths';
import { normalizeAppLocale } from '@/i18n/locales';
import { readHappyWanReviewWatch } from '@/server/happywan-gallery-review-watch';
import { NextResponse } from 'next/server';
import { getExampleWatchDetail } from '@/server/example-watch-detail-loader';

export const dynamic = 'force-dynamic';
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!id || id.length > 200) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const isReview = isHappyWanGalleryReviewId(id);
  const headers = new Headers({ 'Cache-Control': isReview ? 'private, no-store' : 'no-store' });
  if (isReview) headers.set('X-Robots-Tag', 'noindex, nofollow');
  try {
    const detail = isReview
      ? await readHappyWanReviewWatch(id, request, normalizeAppLocale(request.headers.get('x-example-locale')))
      : await getExampleWatchDetail(id);
    return NextResponse.json(detail ? { detail } : { error: 'Not found' }, {
      status: detail ? 200 : 404, headers,
    });
  } catch {
    return NextResponse.json({ error: 'Temporarily unavailable' }, { status: 503, headers });
  }
}
