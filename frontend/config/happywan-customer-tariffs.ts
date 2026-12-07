import type { ManualTariffCell } from '@maxvideoai/pricing';

import { HAPPYWAN_ENGINE_IDS, HAPPYWAN_MODES, HAPPYWAN_RESOLUTIONS } from '@/lib/happywan';
import { happyWanPricesInputVideo } from '@/lib/happywan-pricing';

// Launch retail rates in cents per second, based on the verified US-dollar
// catalog rates and the standard 30% markup. The supplier promotion is temporary.
const RATES = {
  happywan: {
    '480p': { output: 6.5, input: 6.5 },
    '720p': { output: 13, input: 13 },
    '1080p': { output: 26, input: 26 },
  },
  'happywan-prime': {
    '480p': { output: 8.84, input: 5.304 },
    '720p': { output: 18.2, input: 10.92 },
    '1080p': { output: 36.4, input: 21.84 },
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
