import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/server/admin';
import { ADMIN_EXCLUDED_USER_IDS, resolveExcludeAdminParam } from '@/lib/admin/exclusions';
import { readAdminRegistrations, selectAdminRegistrations, summarizeRegistrationVolume } from '@/server/admin-registrations';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
  } catch (response) {
    if (response instanceof Response) return response;
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({
      ok: false,
      error: 'SERVICE_ROLE_NOT_CONFIGURED',
      message: 'Supabase service role key is required to fetch registration totals.',
    });
  }

  const to = new Date().toISOString();
  const excludeInternal = resolveExcludeAdminParam(req.nextUrl.searchParams.get('excludeAdmin') ?? undefined);
  const registrations = await readAdminRegistrations();
  if (!registrations) {
    return NextResponse.json({ ok: false, message: 'Registration data is temporarily unavailable.' }, { status: 503 });
  }

  const accounts = selectAdminRegistrations(registrations, { from: null, to }, excludeInternal ? ADMIN_EXCLUDED_USER_IDS : []);
  return NextResponse.json({
    ok: true,
    stats: summarizeRegistrationVolume(accounts, to),
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}
