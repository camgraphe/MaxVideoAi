import { createHash } from 'node:crypto';
import { isHappyWanEngineId } from '@/lib/happywan';
import { EDITORIAL_OWNED_MEDIA_PREFIX, extractMediaReadKey, extractStorageKeyFromUrl, isOwnedMediaStorageKey } from './storage-read';

export function requiresPrivateHappyWanOutput(engineId: unknown, privateOutput: boolean | undefined): boolean {
  return privateOutput === true && isHappyWanEngineId(engineId);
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
