import { createHash } from 'node:crypto';
import { HAPPYWAN_ENGINE_IDS } from '@/lib/happywan';
import { EDITORIAL_OWNED_MEDIA_PREFIX, extractMediaReadKey, extractStorageKeyFromUrl, isOwnedMediaStorageKey } from './storage-read';

/** Webhooks, interactive refresh and scheduled delivery must recognize exactly the same private jobs. */
export const PRIVATE_FAL_OUTPUT_ENGINES = [...HAPPYWAN_ENGINE_IDS, 'kling-v4-5-preview'] as const;

export function requiresOwnedPrivateFalOutput(engineId: unknown, privateOutput: boolean | undefined): boolean {
  return privateOutput === true && PRIVATE_FAL_OUTPUT_ENGINES.some(id => id === engineId);
}

export function isOwnedPrivateVideoOutput(url: string | null | undefined, userId: string | null | undefined): boolean {
  if (!url || !userId) return false;
  if (!/^https?:\/\//i.test(url) || /[?#]/.test(url)) return false;
  const key = extractStorageKeyFromUrl(url);
  return Boolean(key?.startsWith(`${EDITORIAL_OWNED_MEDIA_PREFIX}/`) && isOwnedMediaStorageKey({ key, userId }));
}

/** Storage policy covers this owner-hashed namespace for originals and derivatives. */
export function ownedPrivateVideoWriteOptions(userId: string | null | undefined) {
  if (!userId) throw new Error('Private video storage requires an owner.');
  return {
    prefix: EDITORIAL_OWNED_MEDIA_PREFIX,
    userId: createHash('sha256').update(userId).digest('hex').slice(0, 32),
    acl: null,
    cacheControl: 'private, no-store',
  } as const;
}

export function privateVideoDerivativeWriteOptions(sourceUrl: string, userId: string | null | undefined) {
  if (!extractMediaReadKey(sourceUrl)?.startsWith(`${EDITORIAL_OWNED_MEDIA_PREFIX}/`)) return undefined;
  if (!isOwnedPrivateVideoOutput(sourceUrl, userId)) throw new Error('Private video source is unavailable.');
  return ownedPrivateVideoWriteOptions(userId);
}
