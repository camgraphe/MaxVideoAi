export const KLING_V45_DEFAULTS = { durationSec: 10, resolution: '480p', aspectRatio: '16:9' } as const;
export const isKlingV45EngineId = (id: string | null | undefined) => id?.trim().toLowerCase() === 'kling-v4-5-preview';

/** These are choices for a new take. A finish belongs to one specific prior Draft. */
export function klingV45ResolutionChoice(engineId: string, resolution: string, locale: string) {
  if (!isKlingV45EngineId(engineId)) return null;
  if (resolution === '480p') {
    return locale.startsWith('fr') ? 'Brouillon 480p' : locale.startsWith('es') ? 'Borrador 480p' : 'Draft 480p';
  }
  if (resolution === '1080p') {
    return locale.startsWith('fr') ? '1080p direct' : locale.startsWith('es') ? '1080p directo' : 'Direct 1080p';
  }
  return null;
}

/** Mixed text has one shared allowance. Scale to integers to keep the boundary exact. */
export function isKlingV45PromptWithinLimit(prompt: string): boolean {
  let remaining = 572_000;
  for (const character of prompt) {
    remaining -= character.codePointAt(0)! <= 0x7f ? 11 : 26;
    if (remaining < 0) return false;
  }
  return true;
}
