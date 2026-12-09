import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { fetchAdminMetrics } from '@/server/admin-metrics';
import { adminErrorToResponse, requireAdmin } from '@/server/admin';
import { ADMIN_EXCLUDED_USER_IDS, resolveExcludeAdminParam } from '@/lib/admin/exclusions';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const filter = req.nextUrl.searchParams.get('excludeAdmin');
    const excludeInternal = filter !== null && resolveExcludeAdminParam(filter);
    const metrics = await fetchAdminMetrics(req.nextUrl.searchParams.get('range'), {
      excludeUserIds: excludeInternal ? ADMIN_EXCLUDED_USER_IDS : [],
      excludeManualAdminTopups: excludeInternal,
    });
    return NextResponse.json({ ok: true, ...metrics });
  } catch (error) {
    return adminErrorToResponse(error);
  }
}
