import type { ManualTariffCell } from '@maxvideoai/pricing';

import { HAPPYWAN_ENGINE_IDS, HAPPYWAN_MODES, HAPPYWAN_RESOLUTIONS } from '@/lib/happywan';
import { happyWanPricesInputVideo } from '@/lib/happywan-pricing';

// Launch retail rates in cents per second, set at 1.6 times the Fal list rates.
// The temporary supplier promotion only affects settlement.
const RATES = {
  happywan: {
    '480p': { output: 8, input: 8 },
    '720p': { output: 16, input: 16 },
    '1080p': { output: 32, input: 32 },
  },
  'happywan-prime': {
    '480p': { output: 10.88, input: 6.528 },
    '720p': { output: 22.4, input: 13.44 },
    '1080p': { output: 44.8, input: 26.88 },
  },
} as const;

export const happyWanCustomerTariffs: ManualTariffCell[] = HAPPYWAN_ENGINE_IDS.flatMap(engineId =>
  HAPPYWAN_MODES.flatMap(mode => HAPPYWAN_RESOLUTIONS.map(resolution => {
    const rate = RATES[engineId][resolution];
    const withInput = happyWanPricesInputVideo(mode);
    const terms = [
      { unit: 'output_seconds', centsPerUnit: rate.output },
      ...(withInput ? [{ unit: 'input_video_seconds', centsPerUnit: rate.input }] : []),
    ];
    return {
      id: `${engineId}-${mode}-${resolution}-20261207`,
      source: 'versioned',
      version: 1,
      currency: 'USD',
      effectiveFrom: '2026-12-07T00:00:00.000Z',
      selector: { engineId, mode, resolution, durationSec: 'continuous',
        ...(withInput ? { inputVideoDurationSec: 'continuous' } : {}) },
      price: { kind: 'unit_terms', rounding: 'up', terms },
    };
  })),
);
