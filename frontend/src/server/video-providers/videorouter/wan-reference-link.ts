import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { resolveMcpAcquisitionSigningSecret } from '@/lib/mcp-acquisition';
import { resolveSiteOrigin } from '@/lib/siteOrigin';
import { isOwnedMediaStorageKey } from '@/server/storage-read';

export const WAN_REFERENCE_PATH = '/api/provider-media/wan-image';
const tokenPrefix = 'wanref1_';
const grantSchema = z.object({
  origin: z.string().url(),
  key: z.string().min(1).max(1024),
  userId: z.string().min(1).max(256),
  attemptId: z.number().int().positive().safe(),
  reference: z.number().int().min(1).max(32),
  issued: z.number().int().nonnegative().safe(),
  expires: z.number().int().positive().safe(),
}).strict();
export type WanReferenceGrant = z.infer<typeof grantSchema>;

function referenceKey(): Buffer {
  return createHmac('sha256', resolveMcpAcquisitionSigningSecret()).update('wan-provider-image-read-v1:key').digest();
}

function referenceOrigin(): string {
  // A branch qualification must resolve its handler and database in the same deployment.
  const origin = process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL
    ? new URL(`https://${process.env.VERCEL_URL}`).origin : resolveSiteOrigin();
  if (new URL(origin).protocol !== 'https:') throw new Error('Wan reference delivery requires HTTPS.');
  return origin;
}

/** The bearer grants only a read on the existing owned key. Identifiers stay opaque in the provider URL. */
export function createWanReferenceLink(
  input: Pick<WanReferenceGrant, 'key' | 'userId' | 'attemptId' | 'reference'>, expiresInSeconds: number, now = Date.now(),
): string {
  if (!isOwnedMediaStorageKey(input) || !Number.isInteger(expiresInSeconds) || expiresInSeconds < 1 || expiresInSeconds > 3600) {
    throw new Error('MEDIA_NOT_AVAILABLE');
  }
  const issued = Math.floor(now / 1000);
  const grant = grantSchema.parse({ ...input, origin: referenceOrigin(), issued, expires: issued + expiresInSeconds });
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', referenceKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(grant), 'utf8'), cipher.final()]);
  const link = new URL(WAN_REFERENCE_PATH, grant.origin);
  link.searchParams.set('token', tokenPrefix + Buffer.concat([iv, encrypted, cipher.getAuthTag()]).toString('base64url'));
  return link.href;
}

/** The handler checks expiry again immediately before issuing the method-specific redirect. */
export function readWanReferenceGrant(url: URL, now: number): WanReferenceGrant | null {
  const token = url.searchParams.get('token') ?? '';
  if (url.pathname !== WAN_REFERENCE_PATH || url.searchParams.size !== 1 || url.protocol !== 'https:'
      || !token.startsWith(tokenPrefix) || token.length > 4096) return null;
  try {
    const encoded = token.slice(tokenPrefix.length);
    const envelope = Buffer.from(encoded, 'base64url');
    if (envelope.length <= 28 || envelope.toString('base64url') !== encoded) return null;
    const decipher = createDecipheriv('aes-256-gcm', referenceKey(), envelope.subarray(0, 12));
    decipher.setAuthTag(envelope.subarray(-16));
    const bytes = Buffer.concat([decipher.update(envelope.subarray(12, -16)), decipher.final()]);
    const grant = grantSchema.parse(JSON.parse(bytes.toString('utf8')));
    const seconds = Math.floor(now / 1000);
    if (grant.origin !== url.origin || grant.origin !== referenceOrigin() || grant.issued > seconds
      || grant.expires <= grant.issued || grant.expires - grant.issued > 3600
      || !isOwnedMediaStorageKey(grant)) return null;
    // Old, authentic links no longer generate database traffic. A recently late probe can be diagnosed.
    return seconds < grant.expires + 300 ? grant : null;
  } catch { return null; }
}
