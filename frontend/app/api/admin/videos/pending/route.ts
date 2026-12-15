import { NextResponse, type NextRequest } from 'next/server';
import { isDatabaseConfigured } from '@/lib/db';
import { requireAdmin, adminErrorToResponse } from '@/server/admin';
import { parseModerationSurface as parseSurface, parseModerationBucket } from '@/lib/admin/moderation-filters';
import { readModerationQueue } from '@/server/admin-moderation-queue';
import { readModerationModelReport } from '@/server/admin-moderation-report';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
  } catch (error) {
    return adminErrorToResponse(error);
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: false, error: 'Base indisponible.' }, { status: 503 });
  }
  const params = new URL(req.url).searchParams;
  const surface = parseSurface(params.get('surface'));
  const days = Number(params.get('days'));
  const headers = { 'Cache-Control': 'private, no-store' };
  try {
    if (params.get('report') === 'models') {
      const report = await readModerationModelReport(surface, days);
      return NextResponse.json({ ok: true, ...report }, { headers });
    }
    const page = await readModerationQueue({
      surface, days, bucket: parseModerationBucket(params.get('bucket')), queryText: params.get('q'),
      jobId: params.get('jobId'), engineId: params.get('engineId'),
      cursor: params.get('cursor'), limit: Number(params.get('limit') ?? 30),
    });
    return NextResponse.json({ ok: true, ...page }, { headers });
  } catch (error) {
    console.error('[admin/videos/pending] failed', error);
    return NextResponse.json({ ok: false, error: 'Impossible de charger les créations.' }, { status: 500, headers });
  }
}
