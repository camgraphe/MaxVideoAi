import { getHappyWanInputVideoDurationSec, isHappyWanEngineId } from '@/lib/happywan';
import { getWan3InputVideoDurationSec, isWan3EngineId } from '@/lib/wan3-pricing';
import { bytePlusInputVideoDurationSec, isBytePlusInputVideoPricingModel } from '@/server/byteplus-accounting';

/** Use only verified originals and the server's frozen Seedance workflow facts. */
export function getGenerationInputVideoDurationSec(
  engineId: string,
  references: readonly { kind: string; url?: string; durationSec?: number | null }[],
  workflowDurationSec?: number,
): number | undefined {
  if (isHappyWanEngineId(engineId)) return getHappyWanInputVideoDurationSec(references);
  if (engineId === 'kling-v4' || engineId === 'kling-v4-flash') {
    return references.filter(ref => ref.kind === 'video').reduce((total, ref) => total + (ref.durationSec ?? NaN), 0);
  }
  if (isBytePlusInputVideoPricingModel(engineId)) {
    return workflowDurationSec ?? bytePlusInputVideoDurationSec(engineId, references);
  }
  if (isWan3EngineId(engineId)) return workflowDurationSec ?? getWan3InputVideoDurationSec(references);
  return undefined;
}
