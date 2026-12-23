import { useState } from 'react';
import type { StoryboardDestinationId } from '@/lib/storyboard-destinations';

type Review = {
  destination?: StoryboardDestinationId;
  openingOnly?: boolean;
  useOpening?: boolean;
  cuts?: number[];
  prompts?: Record<string, { base: string; text: string }>;
};

/** Per version and per owner (the parent is keyed by account). No private text or URLs in local storage. */
export function useStoryboardReview(version: string | null) {
  const [reviews, setReviews] = useState<Map<string, Review>>(() => new Map());
  const current = version ? reviews.get(version) : undefined;

  function change(patch: Partial<Review>) {
    if (!version) return;
    setReviews(previous => {
      const result = new Map(previous);
      result.delete(version);
      result.set(version, { ...previous.get(version), ...patch });
      if (result.size > 30) result.delete(result.keys().next().value!);
      return result;
    });
  }
  return { current, change, destinationFor: (id?: string | null) => id ? reviews.get(id)?.destination : undefined };
}
