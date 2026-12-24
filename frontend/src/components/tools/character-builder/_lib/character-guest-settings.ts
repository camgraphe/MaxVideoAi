import { z } from 'zod/v4';
import { characterBuilderAuthoringInput } from '@/lib/character-builder-authoring';
import { normalizeCharacterFormatMode } from '@/lib/character-builder';
import { RECAST_MIN_SECONDS, RECAST_MAX_SECONDS } from '@/lib/character-studio-recast-timing';
import { RECAST_FRAMINGS, RECAST_METHODS, RECAST_RESOLUTIONS } from '@/lib/character-studio-recast-format';
import type { CharacterBuilderState } from '@/types/character-builder';
import type { RecastDraft } from './recast-draft-store';
import { hasCharacterDraftChoices } from './character-studio-state';

// Project only editable public choices. A workspace snapshot can also contain
// account-owned history, identity references, in-flight runs and result IDs.
export function guestCharacterChoices(state: CharacterBuilderState) {
  if (state.characterId || state.referenceImages.length || !hasCharacterDraftChoices(state)) return null;
  const { traits, formatMode, qualityMode, outputMode, outputOptions, consistencyMode, advancedNotes, mustRemainVisible } = state;
  return { traits, formatMode, qualityMode, outputMode, outputOptions, consistencyMode, advancedNotes, mustRemainVisible };
}

export function parseGuestCharacter(value: unknown) {
  const result = characterBuilderAuthoringInput.safeParse(value);
  if (!result.success) return null;
  const { characterId, referenceImages, referenceStrength, traits, outputOptions, formatMode, qualityMode,
    outputMode, consistencyMode, advancedNotes, mustRemainVisible } = result.data;
  if (characterId || referenceImages || referenceStrength !== undefined || !traits || !outputOptions || !qualityMode ||
      !formatMode || !outputMode || !consistencyMode || advancedNotes === undefined || !mustRemainVisible) return null;
  return {
    traits, outputOptions, qualityMode, formatMode: normalizeCharacterFormatMode(formatMode, qualityMode),
    outputMode, consistencyMode, advancedNotes, mustRemainVisible,
  };
}

export function resumeGuestCharacter(state: CharacterBuilderState, choices: NonNullable<ReturnType<typeof parseGuestCharacter>>): CharacterBuilderState {
  // A local account draft always wins. Keep any unrelated output history.
  if (hasCharacterDraftChoices(state)) return state;
  return {
    ...state, ...choices,
    traits: { ...state.traits, ...choices.traits } as CharacterBuilderState['traits'],
    outputOptions: { ...state.outputOptions, ...choices.outputOptions },
  };
}

const recastText = z.object({
  prompt: z.string().max(2000), dialogue: z.string().max(500),
  resolution: z.enum(RECAST_RESOLUTIONS), aspectRatio: z.enum(RECAST_FRAMINGS),
  manualSeconds: z.number().int().min(RECAST_MIN_SECONDS).max(RECAST_MAX_SECONDS).nullable(), method: z.enum(RECAST_METHODS).optional(),
}).strict();

export function guestRecastChoices({ prompt, dialogue, resolution, aspectRatio, manualSeconds, method }: RecastDraft) {
  return { prompt, dialogue, resolution, aspectRatio, manualSeconds, method };
}

export function parseGuestRecast(value: unknown) {
  const result = recastText.safeParse(value);
  return result.success ? result.data : null;
}
