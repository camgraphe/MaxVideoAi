import { estimateBytePlusBillableTokens } from '@/server/byteplus-accounting';
import { getSeedance26ProfileForModel } from '@/server/video-providers/byteplus-modelark-profiles';
import type { Shot } from './shot-list';

export type TakeUsageFields = {
  source_seconds: unknown;
  completion_tokens: unknown;
  accounting_model: string | null;
  accounting_mode: string | null;
  billing_input: string | null;
};

export type TakeUsage = {
  expected: number | null;
  reported: number | null;
  delta: number | null;
  state: 'missing' | 'incompatible' | 'different' | 'matched';
};

// The provider's completion counter and our list-price model are separate from an invoice.
// Never substitute total_tokens, provider_tokens or a dimension-based fallback for a missing reading.
export function compareTakeUsage(film: Shot & { durationSec: number; resolution: string }, row: TakeUsageFields): TakeUsage {
  const withVideo = film.mode === 'v2v' || film.mode === 'extend' || (film.mode === 'ref2v' && film.category === 'later');
  const billingInputType = withVideo ? 'video_input' : 'no_video_input';
  const expected = estimateBytePlusBillableTokens({
    engineId: film.engineId, durationSec: film.durationSec, resolution: film.resolution,
    aspectRatio: film.aspectRatio, billingInputType,
    inputVideoDurationSec: typeof row.source_seconds === 'number' ? row.source_seconds : undefined,
  })?.tokenCount ?? null;
  const n = row.completion_tokens;
  const reported = typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : null;
  if (reported === null || expected === null) return { expected, reported, delta: null, state: 'missing' };
  if (getSeedance26ProfileForModel(row.accounting_model ?? '')?.engineId !== film.engineId
    || row.accounting_mode !== film.mode || row.billing_input !== billingInputType) {
    return { expected, reported, delta: null, state: 'incompatible' };
  }
  const delta = reported - expected;
  return { expected, reported, delta, state: delta === 0 ? 'matched' : 'different' };
}
