import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/server/admin';
import { logAdminAction } from '@/server/admin-audit';
import { getAdminServiceNotice, setServiceNoticeSetting } from '@/server/app-settings';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  await requireAdmin(req);
  return NextResponse.json(await getAdminServiceNotice(), { headers: { 'Cache-Control': 'private, no-store' } });
}

function failure(error: string, status = 400) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function PUT(req: NextRequest) {
  const adminUserId = await requireAdmin(req);
  const body = await req.json().catch(() => null);
  if (typeof body?.enabled !== 'boolean' || typeof body.message !== 'string'
    || (body.revision != null && typeof body.revision !== 'string')) {
    return failure('Vérifiez le message et son état avant d’enregistrer.');
  }
  const enabled = body.enabled;
  const message = body.message.trim();
  if (message.length > 500) return failure('Le message est limité à 500 caractères.');
  if (enabled && !message) return failure('Saisissez un message avant de le publier.');
  try {
    const notice = await setServiceNoticeSetting({ enabled, message }, adminUserId, body.revision);
    if (!notice) return failure('Le message a été modifié dans une autre fenêtre. Rechargez la version actuelle avant de continuer.', 409);
    await logAdminAction({
      adminId: adminUserId,
      action: 'SERVICE_NOTICE_UPDATE',
      route: '/api/admin/service-notice',
      metadata: {
        enabled,
        messageLength: message.length,
        preview: message ? message.slice(0, 120) : null,
      },
    });
    return NextResponse.json({ ok: true, notice });
  } catch (error) {
    console.error('[admin/service-notice] failed to update', error);
    return failure('Enregistrement impossible. Le texte en cours est conservé.', 500);
  }
}
