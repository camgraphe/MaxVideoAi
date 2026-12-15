import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/server/admin';
import { isLegalDocumentKey } from '@/lib/legal';
import { safeDocumentUrl } from '@/lib/admin/legal-document';
import { updateLegalRecord } from '@/server/admin-legal';
import { logAdminAction } from '@/server/admin-audit';

export const runtime = 'nodejs';
const date = z.string().refine(value => Number.isFinite(Date.parse(value)));
const edit = z.object({
  version: z.string().trim().min(1).max(160),
  title: z.string().trim().min(1).max(500).optional(),
  url: z.string().trim().max(2048).refine(safeDocumentUrl).optional(),
  publishedAt: date.nullable().optional(),
  previous: z.object({title:z.string(),version:z.string(),url:z.string(),publishedAt:date.nullable()}).optional(),
});

export async function POST(req: NextRequest, props: {params:Promise<{key:string}>}) {
  let actor;
  try {
    actor = await requireAdmin(req);
  } catch (response) {
    if (response instanceof Response) return response;
    return NextResponse.json({ok:false,error:'Forbidden'}, {status:403});
  }
  const {key} = await props.params;
  const parsed = edit.safeParse(await req.json().catch(() => null));
  if (!isLegalDocumentKey(key) || !parsed.success) {
    return NextResponse.json({ok:false,error:'Vérifiez la version, le titre, le lien et la date.'}, {status:400});
  }
  const value = parsed.data;
  try {
    const document = await updateLegalRecord({...value, key, publishedAt:value.publishedAt ? new Date(value.publishedAt) : new Date()});
    if (!document) return NextResponse.json({
      ok:false,error:'Le registre a changé ou cette fiche est indisponible. Rechargez les documents avant de réessayer.',
    }, {status:409});
    await logAdminAction({
      adminId:actor,action:'LEGAL_DOCUMENT_UPDATE',route:'/api/admin/legal/documents/'+key,
      metadata:{document:key,version:document.version,publishedAt:document.publishedAt},
    });
    return NextResponse.json({ok:true, document});
  } catch (error) {
    console.error('[admin-legal] update failed', error);
    return NextResponse.json({ok:false,error:'Mise à jour impossible. Votre saisie est conservée.'}, {status:500});
  }
}
