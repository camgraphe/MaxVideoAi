import { createHash } from 'node:crypto';
import type { QueryExecutor } from '@/lib/db';
import { REFERENCE_RIGHTS_PATH, REFERENCE_RIGHTS_REQUIRED } from '@/lib/reference-rights';
import { hasReferenceRights } from '@/server/reference-rights';
import { AgentApiError } from './errors';
import { trustedAccountUrlFromOrigin } from './account-destinations';

export function referenceAccountBinding(userId: string) {
  return createHash('sha256').update('reference-rights:' + userId).digest('hex');
}

export async function requireAgentReferenceRights(userId: string, accountUrl: string, executor?: QueryExecutor) {
  if (await hasReferenceRights(userId, executor)) return;
  const url = new URL(REFERENCE_RIGHTS_PATH, trustedAccountUrlFromOrigin(accountUrl));
  url.searchParams.set('account', referenceAccountBinding(userId));
  throw new AgentApiError(REFERENCE_RIGHTS_REQUIRED,
    'Open MaxVideoAI and accept the reference rules once, then retry this action.', false,
    { type: 'open_url', url: url.toString() });
}
