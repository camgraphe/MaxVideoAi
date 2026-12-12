import type { ManualTariffCell } from '@maxvideoai/pricing';
import { MAGI_2_ID, MAGI_2_MAX_DURATION, MAGI_2_MIN_DURATION, MAGI_2_MODES, MAGI_2_RESOLUTION } from '@/lib/magi-2';

// Freeze retail prices per supported duration. Round the full clip up once,
// never each second. Source footage and sound do not add billable seconds.
const tenthsOfCentPerOutputSecond = 128;

export const magi2CustomerTariffs: ManualTariffCell[] = MAGI_2_MODES.flatMap(mode =>
  Array.from({ length: MAGI_2_MAX_DURATION - MAGI_2_MIN_DURATION + 1 }, (_, index): ManualTariffCell => {
    const seconds = MAGI_2_MIN_DURATION + index;
    return {
      id: `magi-2-${mode}-${seconds}s-20261212`,
      source: 'versioned',
      version: 1,
      currency: 'USD',
      effectiveFrom: '2026-12-12T00:00:00.000Z',
      selector: { engineId: MAGI_2_ID, mode, resolution: MAGI_2_RESOLUTION, durationSec: String(seconds) },
      price: { kind: 'fixed', customerCents: Math.ceil(seconds * tenthsOfCentPerOutputSecond / 10) },
    };
  }),
);
