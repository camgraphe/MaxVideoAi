import type { StoryboardPreset } from '@/lib/storyboard-destinations';
import { buildStoryboardGeneratorPrompt, extractStoryboardGeneratorDraftFromPrompt } from '@/lib/storyboard-generator-handoff';
import { buildStoryboardPrompt, type StoryboardPromptInput } from './storyboard-prompt';
import { storyboardSnapshot } from './storyboard-revision';
import { buildStoryboardShotPlan } from './storyboard-shot-plan';

type PreviewInput = Omit<StoryboardPromptInput, 'targetModel'> & {
  destination: StoryboardPreset;
  directions?: string[];
};

/** Public and draft samples follow the same shot mapping as a restored render. */
export function previewStoryboardVideoPrompt({ destination, ...options }: PreviewInput) {
  const input = { ...options, targetModel: 'seedance' as const };
  const rendered = buildStoryboardPrompt({ ...input, shotPlan: input.shotPlan ?? buildStoryboardShotPlan(input) });
  const board = storyboardSnapshot(extractStoryboardGeneratorDraftFromPrompt(rendered), input.orientation === 'portrait');
  return buildStoryboardGeneratorPrompt({ ...board, durationSec: options.durationSec, cuts: options.cuts, targetModel: destination });
}
