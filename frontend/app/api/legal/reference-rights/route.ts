import { NextRequest, NextResponse } from 'next/server';
import { getRouteAuthContext } from '@/lib/supabase-ssr';
import { REFERENCE_RIGHTS_VERSION } from '@/lib/reference-rights';
import { acceptReferenceRights, hasReferenceRights } from '@/server/reference-rights';
import { isSameOriginConsentRequest } from '@/server/mcp/oauth-consent';

const options = { headers: { 'Cache-Control': 'private, no-store' } };
export async function GET(request: NextRequest) {
  const { userId } = await getRouteAuthContext(request);
  if (!userId) return NextResponse.json({ error: 'UNAUTHORIZED' }, { ...options, status: 401 });
  return NextResponse.json({ userId, accepted: await hasReferenceRights(userId), version: REFERENCE_RIGHTS_VERSION }, options);
}

export async function POST(request: NextRequest) {
  if (!isSameOriginConsentRequest(request)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
  const { userId } = await getRouteAuthContext(request);
  if (!userId) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (body?.accepted !== true || body?.version !== REFERENCE_RIGHTS_VERSION || body?.userId !== userId
    || !['en', 'fr', 'es'].includes(body.locale)) {
    return NextResponse.json({ error: 'INVALID_ACCEPTANCE' }, { status: 409 });
  }
  await acceptReferenceRights(userId, body.locale);
  return NextResponse.json({ accepted: true, userId, version: REFERENCE_RIGHTS_VERSION }, options);
}
