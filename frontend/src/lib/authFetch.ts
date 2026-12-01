'use client';

import { needsReferencePreflight } from '@/lib/reference-rights';
import { fetchWithSession } from './session-fetch';
export { hasAuthFetchSessionHint } from './session-fetch';

export function authFetch(
  input: RequestInfo | URL, init?: RequestInit, canContinue?: () => boolean, expectedUserId?: string,
): Promise<Response> {
  if (typeof window === 'undefined' || typeof input !== 'string'
    || !needsReferencePreflight(input.split('?')[0], init?.method, init?.body)
    || new Headers(init?.headers).get('x-upload-purpose') === 'editorial-draft') {
    return fetchWithSession(input, init, canContinue, expectedUserId);
  }

  return fetchWithSession(input, init, canContinue, expectedUserId, async (headers, ownerId) => {
    const { ensureReferenceRights } = await import('@/components/legal/ensure-reference-rights.client');
    const authHeaders = new Headers();
    const authorization = headers.get('authorization');
    if (authorization) {
      authHeaders.set('authorization', authorization);
      authHeaders.set('x-maxvideoai-auth-mode', 'bearer');
    }
    const owner = await ensureReferenceRights(ownerId, {
      headers: authHeaders, credentials: init?.credentials, signal: init?.signal, canContinue,
    });
    headers.set('x-reference-rights-owner', owner);
  });
}
