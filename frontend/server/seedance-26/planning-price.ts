import { seedance26CustomerTariffs } from '@/config/seedance-26-customer-tariffs';
import { getBytePlusVideoListRate } from '@/server/byteplus-list-tariff';
import { estimateBytePlusOutputTokens } from '@/server/byteplus-accounting';
import type { Shot } from './shot-list';

/** USD estimates for one take, before any account-specific adjustment. Never infer still or edit prices. */
export function planningPrice(shot: Shot) {
  const { engineId, resolution, aspectRatio, durationSec, mode } = shot;
  if (shot.category === 'image' || shot.category === 'later') return null;
  if (!resolution || !durationSec) throw new Error('Missing settings for ' + shot.id);
  const tokens = estimateBytePlusOutputTokens({ engineId, resolution, aspectRatio, durationSec });
  const price = seedance26CustomerTariffs.find(({ selector: s }) =>
    s.engineId === engineId && s.mode === mode && s.aspectRatio === aspectRatio && s.resolution === resolution
    && s.durationSec === String(durationSec) && s.billingInputType === 'no_video_input')?.price;
  if (!tokens || price?.kind !== 'fixed') throw new Error('No matching tariff for ' + shot.id);
  const rate = getBytePlusVideoListRate({
    profile: engineId.endsWith('flash') ? 'seedance26Flash' : 'seedance26',
    resolution, billingInputType: 'no_video_input',
  });
  return { customerCents: price.customerCents, listMicros: Math.round(tokens.tokenCount * rate.unitPriceUsdPer1kTokens * 1000) };
}
