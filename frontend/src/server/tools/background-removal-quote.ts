import { createHash, randomUUID } from 'node:crypto';
import type { AcceptedToolQuote } from '@/lib/toolbox/quote';
import type { prepareBackgroundRemoval } from './background-removal-prepare';
import { BackgroundRemovalToolError } from './background-removal-errors';

type PreparedVideo = Awaited<ReturnType<typeof prepareBackgroundRemoval>>;

/** This ties a form to the quoted inputs. Pricing and source validation always run again on the server. */
export function videoRemovalQuoteKey(owner: string, url: string, prepared: PreparedVideo) {
  return [owner, 'video', url, prepared.backgroundColor, prepared.outputCodec, prepared.preserveAudio,
    prepared.videoMetadata.width, prepared.videoMetadata.height, prepared.sourceDuration, prepared.videoMetadata.fps,
    prepared.sourceHasAudio, prepared.sourceDigest, prepared.sourceRef] as const;
}

function fingerprint(key: readonly unknown[], price: AcceptedToolQuote, id: string) {
  return createHash('sha256').update(JSON.stringify([key, price.totalCents, price.currency, id])).digest('hex');
}

export function issueRemovalQuote(key: readonly unknown[], price: AcceptedToolQuote) {
  const quoteId = randomUUID();
  return { totalCents: price.totalCents, currency: price.currency, quoteId, inputKey: fingerprint(key, price, quoteId) };
}

export function requireRemovalQuote(accepted: AcceptedToolQuote | undefined, key: readonly unknown[], price: AcceptedToolQuote) {
  if (!accepted || typeof accepted.quoteId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(accepted.quoteId) ||
      accepted.currency !== price.currency || accepted.totalCents !== price.totalCents || price.totalCents < 1 ||
      accepted.inputKey !== fingerprint(key, price, accepted.quoteId)) {
    throw new BackgroundRemovalToolError('Review the price for this file and export before processing.', { status: 409, code: 'quote_changed' });
  }
  return accepted.quoteId;
}
