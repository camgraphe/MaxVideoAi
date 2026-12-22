export const KLING_V45_DEFAULTS = { durationSec: 10, resolution: '480p', aspectRatio: '16:9' } as const;
export const isKlingV45EngineId = (id: string | null | undefined) => id?.trim().toLowerCase() === 'kling-v4-5-preview';

/** Mixed text has one shared allowance. Scale to integers to keep the boundary exact. */
export function isKlingV45PromptWithinLimit(prompt: string): boolean {
  let remaining = 572_000;
  for (const character of prompt) {
    remaining -= character.codePointAt(0)! <= 0x7f ? 11 : 26;
    if (remaining < 0) return false;
  }
  return true;
}
