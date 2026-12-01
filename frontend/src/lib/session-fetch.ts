'use client';

import { readLastKnownUserId } from '@/lib/last-known';
import { hasSupabaseAuthCookie } from '@/lib/supabase-session-hint';

type FetchInput = Parameters<typeof fetch>[0];
type FetchInit = Parameters<typeof fetch>[1];

export async function fetchWithSession(
  input: FetchInput,
  init?: FetchInit,
  canContinue?: () => boolean,
  expectedUserId?: string,
  beforeDispatch?: (headers: Headers, ownerId?: string) => Promise<void>,
): Promise<Response> {
  const headers = new Headers(init?.headers ?? {});
  let token: string | null = null;
  let ownerId = expectedUserId;
  // An explicit token is authoritative; do not insert a session await before its dispatch.
  if (!headers.has('Authorization') && (readLastKnownUserId() || hasSupabaseAuthCookie())) {
    try {
      const { supabase } = await import('@/lib/supabaseClient');
      const { data } = await supabase.auth.getSession();
      token = data.session?.access_token ?? null;
      ownerId ??= data.session?.user?.id;
    } catch {
      token = null;
    }
  }

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const credentials = init?.credentials ?? 'include';

  if (beforeDispatch) {
    init?.signal?.throwIfAborted();
    if (canContinue?.() === false) throw new DOMException('Request canceled before dispatch.', 'AbortError');
    await beforeDispatch(headers, ownerId);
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
