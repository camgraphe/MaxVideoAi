import type { PublicationStatus } from '@/server/editorial/publication-queue';

const labels: Record<PublicationStatus, string> = {
  queued: 'Publication en attente',
  processing: 'Préparation en cours',
  'awaiting-ci': 'Vérifications en cours',
  'awaiting-deployment': 'Déploiement en cours',
  published: 'Publication vérifiée',
  blocked: 'Intervention requise',
  cancelled: 'Publication annulée',
};

export function getEditorialStatusLabel(status: PublicationStatus | null, approvedAt: string | null) {
  return status ? labels[status] : approvedAt ? 'Approuvé · non publié' : 'Brouillon';
}

export function editorialStage(status: PublicationStatus | null, corrections: number) {
  if (corrections || status === 'blocked' || status === 'cancelled') return 'attention';
  if (!status) return 'review';
  return status === 'published' ? 'live' : 'running';
}
