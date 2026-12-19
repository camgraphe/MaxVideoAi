import { isSeedance26EngineId } from './seedance-model-variants';
import { resolveSeedanceEditSourceFacts } from './seedance-source-framing';

const object = (v: unknown) =>
  v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};

/** A source-locked edit inherits its running time. The quoted whole-second
 * tariff class is still part of the receipt and must never be recalculated here. */
export function recordedEditTiming(engineId: unknown, settings: unknown, quoted: unknown) {
  if (typeof engineId !== 'string' || !isSeedance26EngineId(engineId)) return;
  const snapshot = object(settings);
  const source = object(snapshot.seedanceEditSource);
  if (snapshot.inputMode !== 'v2v' || snapshot.engineId !== engineId || object(snapshot.core).durationSec !== quoted ||
      source.outputDuration !== 'source' || source.outputAspectRatio !== 'source' ||
      typeof source.durationSec !== 'number' || typeof source.width !== 'number' || typeof source.height !== 'number') return;
  try {
    const facts = resolveSeedanceEditSourceFacts({ durationSec:source.durationSec, width:source.width, height:source.height });
    if (facts.billedDurationSec === quoted && facts.billedDurationSec === source.billedDurationSec &&
        facts.pricingAspectRatio === source.pricingAspectRatio) return facts;
  } catch { /* Invalid or obsolete receipt. Keep the existing display. */ }
}
