import { NextResponse, type NextRequest } from 'next/server';
import { isCreatorRewardsEnabled } from '@/config/creator-rewards';
import { getRouteAuthContext } from '@/lib/supabase-ssr';
import { AdminAuthError, requireAdmin } from '@/server/admin';
import { readBoundedJsonBody } from '@/server/read-bounded-json-body';
import { CreatorProgramError, parseCreatorAction, parseReviewAction } from './input';
import { listCreatorGallery, readAdminDashboard, readCreatorDashboard } from './reads';
import { runAdminAction } from './review';
import { runCreatorAction, trackCreatorLink } from './submissions';

const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };
export function jsonCreatorResponse(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers });
}

async function handle(callback: () => Promise<Response>) {
  if (!isCreatorRewardsEnabled())
    return jsonCreatorResponse({ error: 'Programme fermé.', code: 'closed' }, 404);
  try {
    return await callback();
  } catch (error) {
    if (error instanceof CreatorProgramError)
      return jsonCreatorResponse({ error: error.message, code: error.code }, error.status);
    if (error instanceof AdminAuthError)
      return jsonCreatorResponse({ error: error.message, code: 'auth_required' }, error.status);
    console.error('[creator-rewards] operation failed', {
      type: error instanceof Error ? error.name : 'Unknown',
    });
    return jsonCreatorResponse(
      { error: 'Le programme est momentanément indisponible.', code: 'unavailable' },
      503,
    );
  }
}
async function requestBody(req: NextRequest) {
  const origin = req.headers.get('origin');
  // Next normalizes a numeric loopback URL to localhost in development. Preserve the actual browser
  // authority (including port), without trusting forwarded-host headers.
  const loopbackAuthority = ['127.0.0.1', 'localhost'].some((host) => {
    const authority = host + (req.nextUrl.port ? ':' + req.nextUrl.port : '');
    return req.headers.get('host') === authority && origin === req.nextUrl.protocol + '//' + authority;
  });
  const localOrigin =
    process.env.NODE_ENV === 'development' &&
    ['127.0.0.1', 'localhost'].includes(req.nextUrl.hostname) &&
    loopbackAuthority;
  if (
    (origin && origin !== req.nextUrl.origin && !localOrigin) ||
    req.headers.get('sec-fetch-site') === 'cross-site'
  )
    throw new CreatorProgramError(403, 'origin_denied', 'Origine non autorisée.');
  if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
    throw new CreatorProgramError(415, 'json_required', 'Utilisez le format JSON.');
  try {
    return await readBoundedJsonBody(req, 16000);
  } catch {
    throw new CreatorProgramError(400, 'invalid_json', 'Corps JSON invalide ou trop volumineux.');
  }
}
export function creatorDashboardRequest(req: NextRequest) {
  return handle(async () => {
    const { userId } = await getRouteAuthContext(req);
    if (!userId)
      throw new CreatorProgramError(401, 'signin_required', 'Connectez-vous pour accéder au programme.');
    if (req.method === 'POST') await runCreatorAction(userId, parseCreatorAction(await requestBody(req)));
    return jsonCreatorResponse(await readCreatorDashboard(userId));
  });
}
export function adminCreatorRequest(req: NextRequest) {
  return handle(async () => {
    const adminId = await requireAdmin(req);
    const offset = Number(req.nextUrl.searchParams.get('offset') ?? 0);
    if (!Number.isSafeInteger(offset) || offset < 0)
      throw new CreatorProgramError(400, 'invalid_offset', 'Page invalide.');
    if (req.method === 'POST') await runAdminAction(adminId, parseReviewAction(await requestBody(req)));
    return jsonCreatorResponse(await readAdminDashboard(offset, req.nextUrl.searchParams.get('userId')));
  });
}
export function creatorGalleryRequest() {
  return handle(async () => jsonCreatorResponse({ posts: await listCreatorGallery() }));
}
export function creatorRedirectRequest(req: NextRequest, code: string) {
  return handle(async () => {
    const prefetch =
      req.headers.has('next-router-prefetch') ||
      /prefetch/i.test(req.headers.get('purpose') ?? req.headers.get('sec-purpose') ?? '');
    const destination = await trackCreatorLink(code, req.method === 'GET' && !prefetch);
    if (!destination) throw new CreatorProgramError(404, 'unknown_link', 'Lien créateur introuvable.');
    return new Response(null, { status: 307, headers: { ...headers, Location: destination } });
  });
}
