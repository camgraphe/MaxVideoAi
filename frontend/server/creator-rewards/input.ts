import type { CreatorAction, CreatorAdminAction } from '@/lib/creator-rewards-contract';

export class CreatorProgramError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
function invalid(message: string): never {
  throw new CreatorProgramError(422, 'invalid_input', message);
}
function record(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) invalid('Une demande JSON est attendue.');
  return body as Record<string, unknown>;
}
function field(value: unknown, label: string, limit: number, optional = false): string {
  if (optional && (value === undefined || value === null)) return '';
  if (typeof value !== 'string' || value.length > limit || (!optional && !value.trim()))
    invalid('Champ invalide : ' + label);
  return value.trim();
}
function uuid(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value))
    invalid('Identifiant invalide.');
  return value;
}
function count(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)
    invalid('Le compteur doit être un entier positif ou nul.');
  return value;
}
export function parseCreatorAction(raw: unknown): CreatorAction {
  const b = record(raw);
  if (b.action === 'join') return { action: 'join' };
  if (b.action === 'requestRecheck')
    return { action: 'requestRecheck', claimId: uuid(b.claimId), note: field(b.note, 'note', 1500, true) };
  if (b.action === 'withdraw') return { action: 'withdraw', claimId: uuid(b.claimId) };
  if (b.action === 'submit')
    return {
      action: 'submit',
      postUrl: field(b.postUrl, 'lien', 2048),
      proofNote: field(b.proofNote, 'note', 1500, true),
      originalClaimId: b.originalClaimId == null ? null : uuid(b.originalClaimId),
    };
  return invalid('Action inconnue.');
}
export function parseReviewAction(raw: unknown): CreatorAdminAction {
  const b = record(raw);
  if (b.action === 'admit') return { action: 'admit', userId: field(b.userId, 'compte', 128) };
  if (b.action === 'qualify') {
    if (b.disclosureAtPublication !== true || b.originalClaimId === undefined)
      return invalid('Vérifiez la création et sa déclaration commerciale.');
    return {
      action: 'qualify',
      claimId: uuid(b.claimId),
      disclosureAtPublication: true,
      originalClaimId: b.originalClaimId === null ? null : uuid(b.originalClaimId),
    };
  }
  if (b.action !== 'review') return invalid('Action inconnue.');
  const claimId = uuid(b.claimId);
  if (b.decision === 'reject' || b.decision === 'withdraw')
    return { action: 'review', claimId, decision: b.decision, note: field(b.note, 'motif', 1500) };
  if (b.decision !== 'approve' || b.ownershipVerified !== true || b.brandVerified !== true)
    return invalid('Confirmez l’identité de l’auteur et la mention de MaxVideoAI.');
  const verifiedViews = b.verifiedViews == null ? null : count(b.verifiedViews);
  const organicViews = b.organicViews == null ? null : count(b.organicViews);
  if (organicViews !== null && verifiedViews !== null && organicViews > verifiedViews)
    return invalid('Les vues organiques dépassent le total.');
  return {
    action: 'review',
    claimId,
    decision: 'approve',
    note: field(b.note, 'note', 1500, true),
    author: field(b.author, 'compte public', 160),
    verifiedViews,
    organicViews,
    organicEvidence: field(b.organicEvidence, 'justificatif organique', 1500, organicViews === null),
    ownershipVerified: true,
    brandVerified: true,
    disclosureVerified: b.disclosureVerified === true,
    linkVerified: b.linkVerified === true,
    ...(b.originalClaimId === undefined
      ? {}
      : { originalClaimId: b.originalClaimId === null ? null : uuid(b.originalClaimId) }),
  };
}
