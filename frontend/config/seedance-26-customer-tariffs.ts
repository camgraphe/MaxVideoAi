import type { ManualTariffCell } from '@maxvideoai/pricing';
import { seedance26IncludedInputSeconds } from '../lib/seedance-26-input-estimate';

// Literal amounts in 1/10000 cent per billable second, standard ×2 / Flash ×1.6.
// ModelArk LIST verified on December 18. The two versions activate independently.
// Keep the original text/image identities. Video classes are separate and
// require a verified source duration. Round only once, on the full shot.
const rates = {
  'seedance-2-6': { '720p': [505440, 302400], '1080p': [1244160, 748440], '4k': [2021760, 1244160] },
  'seedance-2-6-flash': { '720p': [162432, 96768], '1080p': [326592, 194400] },
} as const;

const classes = [
  ['t2v', false], ['i2v', false], ['ref2v', false],
  ['ref2v', true], ['v2v', true], ['extend', true],
] as const;

export const seedance26CustomerTariffs: ManualTariffCell[] = Object.entries(rates).flatMap(([engineId, sizes]) =>
  Object.entries(sizes).flatMap(([resolution, [output, video]]) =>
    classes.flatMap(([mode, hasVideo]) =>
      ['16:9', '9:16'].flatMap(aspectRatio =>
        Array.from({ length: 27 }, (_, i): ManualTariffCell => {
          const seconds = i + 4;
          const includedUnits = seedance26IncludedInputSeconds(seconds);
          return {
            id: [engineId, mode, resolution, aspectRatio.replace(':', 'x'), seconds + 's',
              ...(hasVideo ? ['source'] : []), '20261218'].join('-'),
            source: 'versioned', version: 1, currency: 'USD', effectiveFrom: '2026-12-18T00:00:00.000Z',
            selector: { engineId, mode, resolution, aspectRatio, durationSec: String(seconds),
              ...(hasVideo ? { billingInputType: 'video_input', inputVideoDurationSec: 'continuous' }
                : { billingInputType: 'no_video_input' }) },
            price: hasVideo ? {
              kind: 'unit_components', rounding: 'up', components: [{ id: 'retail', rounding: 'none',
                flatCents: (seconds + includedUnits) * video / 10000,
                terms: [{ unit: 'input_video_seconds', centsPerUnit: video / 10000, includedUnits }] }],
            } : { kind: 'fixed', customerCents: Math.ceil(seconds * output / 10000) },
          };
        }),
      ),
    ),
  ),
);
