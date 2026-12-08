import { isHappyWanEngineId } from '@/lib/happywan';
import { happyWanPricesInputVideo } from '@/lib/happywan-pricing';

import { buildManualTariffCoverageScenario, type ManualTariffCoverageScenario } from './manual-tariff-coverage';

export function withHappyWanTariffDurations(
  template: ManualTariffCoverageScenario, durationSec: number, inputVideoDurationSec: number,
): ManualTariffCoverageScenario {
  return buildManualTariffCoverageScenario({
    ...template.context, durationSec, inputVideoDurationSec, hasVideoInput: inputVideoDurationSec > 0,
  }, template.capabilityKey);
}

export function resolveHappyWanTariffScenarioId(
  scenarios: readonly ManualTariffCoverageScenario[], id: string,
): ManualTariffCoverageScenario | undefined {
  const values = new URLSearchParams(id.replaceAll('|', '&'));
  const engineId = values.get('engineId');
  if (!isHappyWanEngineId(engineId)) return undefined;
  const mode = values.get('mode');
  if (!mode || !happyWanPricesInputVideo(mode)) return undefined;
  const example = scenarios.find(row => row.modelId === engineId && row.selector.mode === mode
    && row.selector.resolution === values.get('resolution'));
  if (!example || !values.has('durationSec')) return undefined;
  try {
    const resolved = withHappyWanTariffDurations(example, Number(values.get('durationSec')),
      Number(values.get('inputVideoDurationSec') ?? 0));
    return resolved.id === id ? resolved : undefined;
  } catch {
    return undefined;
  }
}
