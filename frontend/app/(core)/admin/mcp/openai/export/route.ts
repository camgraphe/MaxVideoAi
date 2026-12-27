import { type NextRequest, NextResponse } from 'next/server';
import { resolveExcludeAdminParam } from '@/lib/admin/exclusions';
import { requireAdmin } from '@/server/admin';
import { loadPluginReport } from '@/server/openai-plugin-analytics/load';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try { await requireAdmin(request); } catch { return new Response(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } }); }
  const { searchParams } = request.nextUrl;
  const report = await loadPluginReport(searchParams.get('range'), resolveExcludeAdminParam(searchParams.getAll('excludeAdmin')), searchParams.get('date'));
  const stamp = report.window.until.slice(0, 19).replaceAll(':', '-');
  return NextResponse.json(report, { headers: {
    'Cache-Control': 'private, no-store',
    'Content-Disposition': `attachment; filename="plugin-openai-${report.window.period}-${stamp}Z.json"`,
  } });
}
