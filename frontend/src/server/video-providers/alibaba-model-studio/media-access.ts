import { createOwnedMediaReadUrl } from '@/server/owned-media-read-access';
import { sanitizeProviderMediaDiagnostics } from '@/server/provider-media-diagnostics';
import { createWanReferenceLink } from '../videorouter/wan-reference-link';
import { noteWanReferenceDelivery } from '../videorouter/wan-reference-delivery';
import { AlibabaModelStudioError } from './errors';
import type { AlibabaVideoPayload } from './types';

/** Wan-only, short-lived transport. Durable inputs and other Alibaba models stay unchanged. */
export async function createWanMediaTransport(
  input: { payload: AlibabaVideoPayload; userId: string; attemptId?: number },
  dependencies: { read?: typeof createOwnedMediaReadUrl; queryFn?: Parameters<typeof noteWanReferenceDelivery>[2] } = {},
): Promise<{ payload: AlibabaVideoPayload; sanitize: (value: unknown) => unknown }> {
  if (input.payload.model !== 'wan3.0-video' && input.payload.model !== 'wan3.0-video-prime') {
    return { payload: input.payload, sanitize: value => value };
  }
  const canonicalByGrant = new Map<string, string>();
  const reads = new Map<string, Promise<string>>();
  const imageLinks = new Map<string, Promise<string>>();
  let linksIssued = 0;
  const readUrl = (url: string, reference?: number): Promise<string> => {
    const cache = reference === undefined ? reads : imageLinks;
    let pending = cache.get(url);
    if (!pending) {
      const read = dependencies.read ?? createOwnedMediaReadUrl;
      const options = { url, userId: input.userId, expiresInSeconds: 3600 };
      const attemptId = input.attemptId;
      const authorize = reference !== undefined && attemptId !== undefined
        ? read(options, {
          sign: async (key, { expiresInSeconds }) => {
            const link = createWanReferenceLink({ key, userId: input.userId, reference, attemptId }, expiresInSeconds);
            linksIssued++;
            return link;
          },
        })
        : read(options);
      pending = authorize
        .then(grant => {
          if (grant !== url) canonicalByGrant.set(grant, url);
          return grant;
        }).catch(error => {
          const unavailable = error instanceof Error && error.message === 'MEDIA_NOT_AVAILABLE';
          // A local grant failure must never submit the inaccessible original to a fallback provider.
          throw new AlibabaModelStudioError('Reference media could not be read.', {
            status: unavailable ? 400 : 503,
            code: unavailable ? 'REFERENCE_INVALID' : 'REFERENCE_ACCESS_FAILED',
            errorClass: unavailable ? 'invalid_request' : 'provider_error',
          });
        });
      cache.set(url, pending);
    }
    return pending;
  };
  const payload = { ...input.payload, input: { ...input.payload.input } };
  let imageIndex = 0;
  if (payload.input.media) payload.input.media = await Promise.all(payload.input.media.map(async media => {
    if (media.type === 'file' || media.type === 'link') return { ...media };
    const isImage = media.type === 'reference_image' || media.type === 'first_frame' || media.type === 'last_frame';
    const reference = input.attemptId !== undefined && isImage ? ++imageIndex : undefined;
    return { ...media, url: await readUrl(media.url, reference) };
  }));
  if (input.attemptId !== undefined && linksIssued > 0) {
    try { await noteWanReferenceDelivery(input.attemptId, linksIssued, dependencies.queryFn); }
    catch { console.warn('[wan-reference] delivery observation unavailable', { attemptId: input.attemptId }); }
  }
  return { payload, sanitize: value => sanitizeProviderMediaDiagnostics(value, canonicalByGrant) };
}
