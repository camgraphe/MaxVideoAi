import { NextResponse, type NextRequest } from 'next/server';
import { FEATURES } from '@/content/feature-flags';
import { referenceRightsResponse } from '@/server/reference-rights';
import { CREATOR_PRIVATE_HEADERS, readCreatorJson, runCreatorHttp } from '@/server/tools/creator-http';
import { exportStoryboardOpening } from '@/server/tools/storyboard-frame';

export const runtime = 'nodejs';

export function POST(request: NextRequest) {
  if (!FEATURES.workflows.toolsSection) return NextResponse.json({ ok: false }, { status: 404, headers: CREATOR_PRIVATE_HEADERS });
  return runCreatorHttp(request, async ({ userId }) => {
    const required = await referenceRightsResponse(request, userId);
    if (required) {
      required.headers.set('Cache-Control', CREATOR_PRIVATE_HEADERS['Cache-Control']);
      return required;
    }
    const { status, frame } = await exportStoryboardOpening(userId, await readCreatorJson(request), request.signal);
    return NextResponse.json({ ok: status === 200, frame }, { status, headers: CREATOR_PRIVATE_HEADERS });
  });
}
