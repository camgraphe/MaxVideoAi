export function isSeedance26EngineId(value?: string | null): value is 'seedance-2-6' | 'seedance-2-6-flash' {
  return value === 'seedance-2-6' || value === 'seedance-2-6-flash';
}

/** Exact variants, not a prefix match: Flash must not inherit flagship-only options. */
export function isSeedance25EngineId(engineId: string | null | undefined): boolean {
  return engineId === 'seedance-2-5' || engineId === 'seedance-2-5-flash';
}

/** Six editorial workflows. An optional final frame is still image-to-video. */
export const SEEDANCE_26_MODES = ['t2v', 'i2v', 'ref2v', 'v2v', 'extend'] as const;

export function isSeedance25Or26EngineId(engineId?: string | null) {
  return isSeedance25EngineId(engineId) || isSeedance26EngineId(engineId);
}

// Edit uses separate duration-aware source facts. The standard 2.6 GA
// contract also inherits the first image for animation, including two frames.
export function seedance26UsesSourceFraming(engineId: string, mode?: string): boolean {
  return (engineId === 'seedance-2-6' && mode === 'i2v') || (isSeedance26EngineId(engineId) && mode === 'extend');
}

/** Match the workspace quote gate and the server's owned-media checks. */
export function seedance26RequiresOwnedMedia(engineId: string, mode: string): boolean {
  return seedance26UsesSourceFraming(engineId, mode) || (isSeedance26EngineId(engineId) && (mode === 'ref2v' || mode === 'v2v'));
}

export function seedanceModelArkReferenceLimits(engineId: string) {
  if (engineId === 'seedance-2-5-flash' || engineId === 'seedance-2-6-flash') return { image: 10, video: 5, audio: 5 };
  if (engineId === 'seedance-2-5' || engineId === 'seedance-2-6') return { image: 30, video: 10, audio: 10 };
  return { image: 9, video: 3, audio: 3 };
}
