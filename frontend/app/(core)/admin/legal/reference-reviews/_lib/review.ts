import type { ReviewRow } from '@/server/reference-rights-review';

export const path = '/admin/legal/reference-reviews';
export const labels: Record<ReviewRow['kind'],string> = {
  identity_requested: 'Identité à vérifier', identity_verified: 'Identité vérifiée', identity_rejected: 'Justificatif refusé',
  rights_requested: 'Autorisation demandée', rights_verified: 'Autorisation vérifiée', rights_disputed: 'Droits contestés',
};

export function reviewLink(params: { user?: string; q?: string; page?: number; event?: string; job?: string }) {
  const fields = new URLSearchParams();
  for (const [key,value] of Object.entries(params)) if (value) fields.set(key,String(value));
  return path+(fields.size ? '?' + fields : '');
}
