import type { ManualTariffCell } from '@maxvideoai/pricing';
import { KLING_V45_DURATIONS, KLING_V45_ID, KLING_V45_MODES, KLING_V45_RESOLUTIONS } from '@/config/fal-engines/kling-v4-5-preview';

// Freeze the approved 2026-12-22 LIST × 1.50 amounts independently of future
// supplier changes. Round the entire video up to a cent once.
const retailTenthsOfCentPerSecond = { '480p': 99, '1080p': 369 };

export const klingV45CustomerTariffs: ManualTariffCell[] = KLING_V45_MODES.flatMap(mode =>
  KLING_V45_RESOLUTIONS.flatMap(resolution =>
    KLING_V45_DURATIONS.map((durationSec): ManualTariffCell => ({
      id: `${KLING_V45_ID}-${mode}-${resolution}-${durationSec}s-20261222`,
      source: 'versioned',
      version: 1,
      currency: 'USD',
      effectiveFrom: '2026-12-22T00:00:00.000Z',
      selector: { engineId: KLING_V45_ID, mode, resolution, durationSec: String(durationSec) },
      price: { kind: 'fixed', customerCents: Math.ceil(Number(durationSec) * retailTenthsOfCentPerSecond[resolution] / 10) },
    })),
  ),
);
