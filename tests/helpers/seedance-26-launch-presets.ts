import { getRuntimeModelById } from '../../frontend/config/model-runtime';
import type { PublicModelQuoteInput } from '../../frontend/lib/pricing-public-model-contract';

export const seedance26PricingIds = ['seedance-2-6', 'seedance-2-6-flash']
  .filter(id => getRuntimeModelById(id)?.publication.pricing.published);

// Two 720p display cells share one exact request. Only standard has the 4K row.
export const seedance26PresetInputs: PublicModelQuoteInput[] = seedance26PricingIds.flatMap(modelId =>
  ([[10, '720p', false], [5, '720p', false], [8, '1080p', false], [10, '1080p', false],
    [10, '1080p', true], [10, '4k', false]] as const)
    .filter(([, resolution]) => resolution !== '4k' || modelId === 'seedance-2-6')
    .map(([durationSec, resolution, audio]) => ({ modelId, mode: 't2v', durationSec, resolution, audio })),
);
