const reasons: Record<string, string> = {
  reference_download_failed: 'L’hôte n’a pas pu télécharger une image de référence. Consultez les requêtes de cette tentative.',
  REFERENCE_ACCESS_FAILED: 'Accès aux références impossible. Vérifiez le stockage.',
  REFERENCE_INVALID: 'Une référence est indisponible. Vérifiez le média et son propriétaire.',
  VIDEOROUTER_UNCONFIGURED: 'Identifiants VideoRouter indisponibles.',
  VIDEOROUTER_QUOTE_UNAVAILABLE: 'L’hôte n’a pas confirmé les réglages et le plafond d’achat.',
  invalid_api_key: 'Clé API refusée par le fournisseur.',
  missing_scope: 'Autorisation manquante sur la clé du fournisseur.',
  no_compatible_provider: 'L’hôte sélectionné ne prend pas en charge ces réglages.',
  concurrency_limit: 'Limite de tâches simultanées atteinte.',
  rpm_limit: 'Limite de requêtes par minute atteinte.',
  PURCHASE_CEILING: 'Aucune offre compatible sous le plafond d’achat.',
  insufficient_credits: 'Crédits insuffisants. Vérifiez le solde chez le fournisseur.',
  insufficient_provider_credits: 'Crédits insuffisants. Vérifiez le solde chez le fournisseur.',
  spend_cap_exceeded: 'Plafond de dépenses du fournisseur atteint.',
  SUBMISSION_UNCONFIRMED: 'Accusé de réception perdu. Vérifiez la tâche chez le fournisseur avant tout nouvel envoi.',
  UNRECOGNIZED_ACK: 'Réception impossible à rattacher à une tâche. Vérifiez auprès du fournisseur.',
  REQUEST_REJECTED: 'Demande refusée par le fournisseur. Vérifiez les paramètres d’entrée.',
  prompt_blocked: 'Prompt refusé par la modération.',
  reference_image_blocked: 'Image de référence refusée par la modération.',
  missing_image_reference: 'Image mentionnée mais absente des références.',
  identical_keyframes: 'Images de début et de fin identiques.',
  invalid_middle_frame_time: 'La position de l’image intermédiaire doit se situer entre le début et la fin.',
  reference_audio_blocked: 'Audio de référence refusé par la modération.',
  reference_video_blocked: 'Vidéo de référence refusée par la modération.',
  output_video_blocked: 'Vidéo générée refusée par la modération.',
  output_image_blocked: 'Image générée refusée par la modération.',
  content_policy_violation: 'Contenu refusé sans indication de l’élément concerné.',
  internal_error: 'Erreur interne du fournisseur.',
  internal_server_error: 'Erreur interne du fournisseur.',
  service_unavailable: 'Service du fournisseur indisponible.',
  moderation: 'Contenu refusé par le fournisseur.',
  invalid: 'Demande refusée par le fournisseur.',
  invalid_request: 'Paramètre d’entrée invalide.',
  refused: 'Envoi refusé par le fournisseur.',
  polling_stalled: 'État inconnu. Vérifiez la tâche existante.',
  uncertain: 'Envoi non confirmé. Vérifiez la tâche avant tout nouvel envoi.',
  auth_error: 'Identifiants refusés par le fournisseur.',
  billing_or_access: 'Vérifiez les crédits et les autorisations du compte fournisseur.',
  region_mismatch: 'Région configurée refusée par le fournisseur.',
  rate_limit: 'Limite de requêtes du fournisseur atteinte.',
  timeout: 'Délai de réponse du fournisseur dépassé.',
  fal_submit_failed: 'Échec de l’envoi à Fal.',
  fal_fallback_failed: 'Échec du relais par Fal.',
  provider_terminal_failure: 'Échec définitif signalé par le fournisseur.',
};

type MediaLinkAccess = { reference: number; method: 'HEAD' | 'GET'; range: boolean; status: number; observedAt: string };
export type RoutingAttempt = {
  index: number;
  provider: string;
  status: string;
  reason: string | null;
  fallbackProvider: string | null;
  fallbackStatus: string | null;
  linkCount: number | null;
  mediaAccess: MediaLinkAccess[];
};

export type AttemptEvidence = Pick<RoutingAttempt, 'index' | 'provider' | 'status' | 'fallbackProvider' | 'fallbackStatus'> & {
  errorCode: string | null;
  errorClass: string | null;
  signedRedirect: boolean;
  linkCount: unknown;
  mediaAccess: unknown;
};

function mediaLinkAccess(value: unknown): MediaLinkAccess | null {
  if (value === null || typeof value !== 'object') return null;
  const { reference, method, range, status, observedAt } = value as Record<string, unknown>;
  if (typeof reference !== 'number' || !Number.isSafeInteger(reference) || reference < 1 ||
      (method !== 'HEAD' && method !== 'GET') || typeof range !== 'boolean' ||
      typeof status !== 'number' || !Number.isInteger(status) || status < 100 || status > 599 ||
      typeof observedAt !== 'string' || !Number.isFinite(Date.parse(observedAt))) return null;
  return { reference, method, range, status, observedAt: new Date(observedAt).toISOString() };
}

export function projectRoutingAttempt(evidence: AttemptEvidence): RoutingAttempt {
  const { index, provider, status, errorCode, errorClass, fallbackProvider, fallbackStatus } = evidence;
  const knownReason = [errorCode, errorClass].find(key => key != null && Object.hasOwn(reasons, key));
  const reason = knownReason ? reasons[knownReason] : status === 'failed' ? 'Aucun motif précis enregistré.' : null;
  const linkCount = evidence.signedRedirect && typeof evidence.linkCount === 'number' &&
    Number.isSafeInteger(evidence.linkCount) && evidence.linkCount > 0 ? evidence.linkCount : null;
  const mediaAccess = Array.isArray(evidence.mediaAccess)
    ? evidence.mediaAccess.slice(-32).map(mediaLinkAccess).filter((hit): hit is MediaLinkAccess => hit !== null) : [];
  return { index, provider, status, reason, fallbackProvider, fallbackStatus, linkCount, mediaAccess };
}
