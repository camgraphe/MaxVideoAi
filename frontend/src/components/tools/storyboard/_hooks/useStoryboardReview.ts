import { useState } from 'react';
import type { StoryboardPreset, StoryboardVideoResolution } from '@/lib/storyboard-destinations';
import type { PlannedBoards, StoryboardCues } from '@/lib/storyboard-script';
import type { ReviewedVideoPrompt } from '../_lib/storyboard-review';

export type Review = {
  plannedBoards?: PlannedBoards;
  name?: string;
  cues?: StoryboardCues;
  destination?: StoryboardPreset;
  resolution?: StoryboardVideoResolution;
  openingOnly?: boolean;
  generateAudio?: boolean;
  cuts?: number[];
  latestPrompt?: string;
  prompts?: Record<string, ReviewedVideoPrompt>;
};

export function storyboardDraftKey(key: number, count: number, orientation: string, example: boolean, number = 1) {
  return ['draft', key, count, orientation, example, number].join('/');
}

/** Per version and per owner (the parent is keyed by account). No private text or URLs in local storage. */
export function useStoryboardReview(version: string | null) {
  const [reviews, setReviews] = useState<Map<string, Review>>(() => new Map());
  const current = version ? reviews.get(version) : undefined;

  function change(patch: Partial<Review>, replace = false, key = version) {
    if (!key) return;
    setReviews(previous => {
      const result = new Map(previous);
      result.delete(key);
      result.set(key, replace ? patch : { ...previous.get(key), ...patch });
      if (result.size > 30) result.delete(result.keys().next().value!);
      return result;
    });
  }
  return {
    version, current, change, forBoard: (id: string) => reviews.get(id), replace: (value: Review, key = version) => change(value, true, key),
    nameFor: (id: string) => reviews.get(id)?.name,
    reviewedCuts: (id: string) => reviews.get(id)?.cuts,
    destinationFor: (id?: string | null) => id ? reviews.get(id)?.destination : undefined,
  };
}
