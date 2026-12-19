import { isSeedance25Or26EngineId } from '@/lib/seedance-model-variants';
import type { EngineCaps, EngineModeAvailability, Mode } from '@/types/engines';
import {
  resolveAgentGenerationModeExecutability,
  type AgentGenerationExecutabilityEnvironment,
} from '@/server/agent-runtime/model-executability';
import { getBytePlusSeedanceModeResolutions } from '@/lib/byteplus-mode-capabilities';
import { resolveBytePlusTransport } from '@/server/video-providers/byteplus-modelark-transport';

/** Runtime readiness supplements the authored capabilities; it never changes identity. */
export function resolveSeedanceModeAvailability(
  engine: EngineCaps,
  mode: Mode,
  environment?: AgentGenerationExecutabilityEnvironment,
): EngineModeAvailability | null {
  if (!isSeedance25Or26EngineId(engine.id)) return null;
  if (!engine.modes.includes(mode)) return { available: false, reason: 'profile_invalid' };
  const decision = resolveAgentGenerationModeExecutability(engine, mode, environment);
  let inheritsSourceVideo = false;
  try { inheritsSourceVideo = mode === 'v2v' && resolveBytePlusTransport(engine.id, mode) === 'modelark'; } catch { /* invalid selection remains closed */ }
  return { available: decision.executable, reason: decision.reason,
    ...(inheritsSourceVideo ? { inheritsSourceVideo: true } : {}) };
}

export function projectSeedanceModeAvailability(engine: EngineCaps, environment?: AgentGenerationExecutabilityEnvironment): EngineCaps {
  if (!isSeedance25Or26EngineId(engine.id)) return engine;
  return {
    ...engine,
    modeAvailability: Object.fromEntries(engine.modes.map((mode) => [mode, resolveSeedanceModeAvailability(engine, mode, environment)])),
    modeCaps: engine.modeCaps ? Object.fromEntries(Object.entries(engine.modeCaps).map(([mode, caps]) => [mode, caps ? {
      ...caps,
      ...(mode==='v2v' ? {durationPolicy:resolveBytePlusTransport(engine.id,mode)==='modelark' ? 'source_video' as const : 'requested' as const} : {}),
      ...(caps.resolution ? { resolution: [...getBytePlusSeedanceModeResolutions(engine.id, mode, caps.resolution,
        resolveBytePlusTransport(engine.id, mode))] } : {}),
    } : caps])) : undefined,
  };
}

// Compatibility for the existing 2.5 quote, preflight and assistant callers.
export {
  resolveSeedanceModeAvailability as resolveSeedance25ModeAvailability,
  projectSeedanceModeAvailability as projectSeedance25ModeAvailability,
};
