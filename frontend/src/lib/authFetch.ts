'use client';

import { needsReferencePreflight } from '@/lib/reference-rights';
import { readLastKnownUserId } from '@/lib/last-known';
import { hasSupabaseAuthCookie } from '@/lib/supabase-session-hint';

type FetchInput = Parameters<typeof fetch>[0];
type FetchInit = Parameters<typeof fetch>[1];

export async function authFetch(input: FetchInput, init?: FetchInit, canContinue?:()=>boolean, expectedUserId?: string): Promise<Response> {
  const headers = new Headers(init?.headers ?? {});
  let token: string | null = null;
  let ownerId = expectedUserId;
  // An explicit token is authoritative; do not insert a session await before its dispatch.
  if (!headers.has('Authorization') && (readLastKnownUserId() || hasSupabaseAuthCookie())) {
    try {
      const { supabase } = await import('@/lib/supabaseClient');
      const { data } = await supabase.auth.getSession();
      token = data.session?.access_token ?? null;
      ownerId ??= data.session?.user.id;
    } catch {
      token = null;
    }
  }

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const credentials = init?.credentials ?? 'include';

  if (typeof window !== 'undefined' && headers.get('x-upload-purpose') !== 'editorial-draft'
    && typeof input === 'string' && needsReferencePreflight(input.split('?')[0], init?.method, init?.body)) {
    const { ensureReferenceRights } = await import('@/components/legal/ensure-reference-rights.client');
    const authHeaders = new Headers();
    const authorization = headers.get('authorization');
    if (authorization) {
      authHeaders.set('authorization', authorization);
      authHeaders.set('x-maxvideoai-auth-mode', 'bearer');
    }
    const owner = await ensureReferenceRights(ownerId, authHeaders);
    headers.set('x-reference-rights-owner', owner);
    init?.signal?.throwIfAborted();
  }

  // Admission may have been revoked while the session lookup was pending.
  if (canContinue?.() === false) throw new DOMException('Request canceled before dispatch.', 'AbortError');
  return fetch(input, {
    ...init,
    headers,
    credentials,
  });
}
export function hasAuthFetchSessionHint(): boolean {
  return Boolean(readLastKnownUserId() || hasSupabaseAuthCookie());
}
