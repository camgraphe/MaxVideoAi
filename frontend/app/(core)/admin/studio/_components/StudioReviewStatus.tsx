import type { ReviewTurn } from '@/server/admin-studio-review/contracts';

export function reviewStateLabel(state: string): string {
  return state === 'ready' ? 'Réponse enregistrée' : state === 'thinking' ? 'En cours' : state === 'failed' ? 'Échec' : state;
}

export function reviewProgressLabel(turn: ReviewTurn): string {
  if (!turn.incomplete) return 'Aucune suite signalée';
  const reason = turn.continuationReason === 'action_limit' ? 'limite d’actions' : turn.continuationReason === 'output_limit' ? 'limite de sortie' : null;
  return `À poursuivre${reason ? ` · ${reason}` : ''}`;
}
