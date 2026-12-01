import { createHash } from 'node:crypto';
import type { QueryExecutor } from '@/lib/db';
import { REFERENCE_RIGHTS_PATH, REFERENCE_RIGHTS_REQUIRED } from '@/lib/reference-rights';
import { hasReferenceRights } from '@/server/reference-rights';
import { AgentApiError } from './errors';
import { trustedAccountUrlFromOrigin } from './account-destinations';

export function referenceAccountBinding(userId: string) {
  return createHash('sha256').update('reference-rights:' + userId).digest('hex');
}

export function referenceAccountHandoff(userId: string, accountUrl: string) {
  const url = new URL(REFERENCE_RIGHTS_PATH, trustedAccountUrlFromOrigin(accountUrl));
  url.searchParams.set('account', referenceAccountBinding(userId));
  return url.toString();
}

export async function requireAgentReferenceRights(userId: string, accountUrl: string, executor?: QueryExecutor) {
  if (await hasReferenceRights(userId, executor)) return;
  throw new AgentApiError(REFERENCE_RIGHTS_REQUIRED,
    'Open MaxVideoAI and accept the reference rules once, then retry this action.', false,
    { type: 'open_url', url: referenceAccountHandoff(userId, accountUrl) });
}
