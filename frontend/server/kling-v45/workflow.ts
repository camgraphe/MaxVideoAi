import { z } from 'zod';
import { KLING_V45_ID } from '@/config/fal-engines/kling-v4-5-preview';
import { customerPricingSnapshot } from '@/lib/customer-pricing-snapshot';
import { customerTariffRevision } from '@/lib/customer-tariff-revision';
import { computeConfiguredPreflight } from '@/server/engines';
import {
  draftJobId, KlingDraftError, readDraftSource, resolveDraftProof, type DraftIdentity, type KlingFinalReservation,
} from './source';

const confirmation = z.object({
  engineId: z.literal(KLING_V45_ID),
  klingDraft: z.object({ draftJobId, confirmedTotalCents: z.number().int().positive().safe(),
    confirmedCurrency: z.string().regex(/^[A-Z]{3}$/u) }).strict(),
  localKey: z.string().min(1).max(256).optional(),
  jobId: draftJobId.optional(),
}).strict();

/** Read-only. Never put a supplier result, URL, request ID or draft token in a browser quote. */
export async function quoteKlingDraft(input: DraftIdentity) {
  const source = await readDraftSource(input);
  if (source.row.finalJobId) return { ok: true, status: 'submitted', jobId: source.row.finalJobId } as const;
  const { mode, durationSec, draftJobId } = source;
  const [{ expiresAt }, price] = await Promise.all([
    resolveDraftProof(source, false),
    computeConfiguredPreflight({ engine: KLING_V45_ID, mode, durationSec, resolution: '1080p', audio: true },
      { bootstrap: false }),
  ]);
  if (expiresAt <= Date.now()) throw new KlingDraftError('DRAFT_EXPIRED');
  const pricing = price.ok ? customerPricingSnapshot(price.pricing) : undefined;
  if (!pricing || !pricing.totalCents || customerTariffRevision(pricing) === null) {
    throw new KlingDraftError('DRAFT_TEMPORARILY_UNAVAILABLE', 503);
  }
  return { ok: true, status: 'ready', draftJobId, mode, durationSec, expiresAt: new Date(expiresAt).toISOString(),
    totalCents: pricing.totalCents, currency: pricing.currency, pricing } as const;
}

/** Start again from the owned take. Its media, mode, framing and length cannot be edited on confirmation. */
export async function prepareKlingFinal(userId: string, raw: unknown) {
  const parsed = confirmation.safeParse(raw);
  if (!parsed.success) throw new KlingDraftError('INVALID_DRAFT_REQUEST', 400);
  const { klingDraft, jobId, localKey } = parsed.data;
  if (jobId === klingDraft.draftJobId) throw new KlingDraftError('INVALID_DRAFT_REQUEST', 400);
  const source = await readDraftSource({ userId, draftJobId: klingDraft.draftJobId });
  const result = await resolveDraftProof(source, true);
  const { mode, durationSec, prompt, aspectRatio, inputs, sourceFingerprint } = source;
  const reservation: KlingFinalReservation = { ...klingDraft, ...result, mode, durationSec, sourceFingerprint };
  return {
    reservation,
    body: {
      engineId: KLING_V45_ID, jobId, localKey, mode, durationSec, durationOption: String(durationSec),
      prompt, resolution: '1080p', iterationCount: 1, payment: { mode: 'wallet' },
      ...(mode === 'i2v' ? { inputs } : { aspectRatio }),
    },
  };
}
