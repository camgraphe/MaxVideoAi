'use client';

import { authFetch } from '@/lib/authFetch';

export class CreatorRequestError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function creatorRequest<T>(path: string, action?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await authFetch(path, {
    method: action ? 'POST' : 'GET',
    cache: 'no-store',
    signal,
    ...(action ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action) } : {}),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw new CreatorRequestError(
      response.status,
      result?.error || 'Le service est momentanément indisponible.',
    );
  }
  return result;
}
