import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/server/admin';
import { isDatabaseConfigured } from '@/lib/db';
import { consentCsv, consentScope } from '@/server/admin-consents';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
  } catch (response) {
    if (response instanceof Response) return response;
    return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: false, error: 'Base indisponible.' }, { status: 503 });
  }
  const scope = consentScope(new URL(req.url).searchParams);
  if (scope.invalid) return NextResponse.json({ok:false, error:'Vérifiez les dates et leur ordre.'}, { status:400 });
  try {
    const csv = await consentCsv(scope);
    const filename = `consents-${new Date().toISOString().replace(/[:.]/g, '-')}.csv`;
    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error('[admin-consents-csv] export failed', error);
    return NextResponse.json({ ok: false, error: 'Export indisponible.' }, { status: 500 });
  }
}
