'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/server/admin';
import { recordReferenceReview } from '@/server/reference-rights-review';
import { path } from './_lib/review';

export async function appendReview(form: FormData) {
  const admin = await requireAdmin();
  try {
    const ok = await recordReferenceReview(admin, {
      userId:form.get('userId'), eventId:form.get('eventId'), kind:form.get('kind'), caseRef:form.get('caseRef'),
      jobId:form.get('jobId') || null, assetId:form.get('assetId') || null,
    });
    if (!ok) return { ok:false, error:'Vérifiez le compte et le propriétaire du média ou de la génération.' };
    revalidatePath(path);
    return { ok:true };
  } catch (error) {
    return { ok:false, error: error instanceof z.ZodError
      ? 'Vérifiez les identifiants et la référence du dossier.'
      : 'Enregistrement indisponible. Vous pouvez réessayer sans créer de doublon.' };
  }
}
