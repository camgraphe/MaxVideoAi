import type { reviewIssues } from '@/server/admin-assistant-review/contracts';

export const issueLabels:Record<typeof reviewIssues[number],string> = {
  context:'Contexte',references:'Références',model_guidance:'Choix du modèle',settings:'Réglages',
  quality:'Qualité',tool_failure:'Erreur d’outil',latency:'Délai',cost:'Coût',other:'Autre',
};
export const verdictLabels:Record<string,string> = { unreviewed:'Sans avis',useful:'Utile',needs_work:'À revoir' };
export const stateLabels:Record<string,string> = {
  complete:'Terminée',completed:'Terminée',partial:'Partielle',failed:'Échec',pending:'En attente',cancelled:'Annulée',
  active:'Active',accepted:'Acceptée',expired:'Expirée',processing:'En cours',rejected:'Refusée',error:'Erreur',
};
export const sourceLabels = { composer:'Create',studio:'Studio',mcp:'Préparations MCP' };
