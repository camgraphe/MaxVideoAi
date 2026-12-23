import { coerceAudioLanguage, coerceAudioVoiceDelivery, coerceAudioVoiceProfile, type AudioLanguage } from './audio-generation';

export const LEGACY_SEED_PROMPT_LIMIT = 2048;

function languageInstruction(language?: AudioLanguage | null, locale?: string | null): string {
  if (language && language !== 'auto') {
    return `Use ${language} pronunciation and natural pacing.`;
  }
  if (locale?.trim()) {
    return `Infer the spoken language from locale ${locale.trim()} and the script text.`;
  }
  return 'Infer the spoken language from the script text.';
}

// Seed 1.0 counts the entire prompt in Unicode code points, including our
// instructions. Use the same text for the counter, new quotes and submission.
export function seedVoicePrompt(input: {
  script: string;
  hasSample: boolean;
  language?: string | null;
  locale?: string | null;
  voiceDelivery?: string | null;
  voiceProfile?: string | null;
}) {
  const script = input.script.replace(/\s+/g, ' ').trim();
  const delivery = coerceAudioVoiceDelivery(input.voiceDelivery) ?? 'cinematic';
  const profile = coerceAudioVoiceProfile(input.voiceProfile) ?? 'balanced';
  const prompt = [
    input.hasSample ? 'Use @Audio1 as the reference voice for speaker character, cadence, and tone.' : null,
    `Voice over script: ${script}`,
    `Delivery: ${delivery}. Voice texture: ${profile}.`,
    languageInstruction(coerceAudioLanguage(input.language), input.locale),
  ].filter(Boolean).join(' ');

  const length = Array.from(script).length;
  const total = Array.from(prompt).length;
  const limit = Math.max(0, LEGACY_SEED_PROMPT_LIMIT - (total - length));
  return { prompt, length, limit, tooLong: total > LEGACY_SEED_PROMPT_LIMIT };
}

export type SeedScriptBudget = Omit<ReturnType<typeof seedVoicePrompt>, 'prompt'>;
