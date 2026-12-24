import { NextResponse, type NextRequest } from 'next/server';
import { FEATURES } from '@/content/feature-flags';
import { CREATOR_PRIVATE_HEADERS, readCreatorJson, runCreatorHttp } from '@/server/tools/creator-http';
import { saveStoryboardScript } from '@/server/tools/storyboard-script';

export const runtime = 'nodejs';

export function PUT(request: NextRequest) {
  if (!FEATURES.workflows.toolsSection) return NextResponse.json({ ok: false }, { status: 404, headers: CREATOR_PRIVATE_HEADERS });
  return runCreatorHttp(request, async ({ userId }) => {
    const { status, version } = await saveStoryboardScript(userId, await readCreatorJson(request));
    return NextResponse.json({ ok: status === 200, version }, { status, headers: CREATOR_PRIVATE_HEADERS });
  });
}
