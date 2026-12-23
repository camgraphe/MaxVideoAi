import {
  DEFAULT_STORYBOARD_DESTINATION,
  getStoryboardDestination,
  type StoryboardDestinationId,
} from '@/lib/storyboard-destinations';
import type { StoryboardTargetModel } from './storyboard-prompt';

// This legacy metadata key is still part of the signed image estimate. Only
// explicitly buying the opening-frame bundle should ever change it to "kling".
export function storyboardLaunchOptions(search: string): {
  bundle: StoryboardTargetModel;
  destination: StoryboardDestinationId;
  example: boolean;
} {
  const params = new URLSearchParams(search);
  const target = params.get('target');
  return {
    bundle: target === 'kling' ? 'kling' : 'seedance',
    destination: (getStoryboardDestination(target) ?? DEFAULT_STORYBOARD_DESTINATION).id,
    example: params.get('example') === 'high-tide',
  };
}
