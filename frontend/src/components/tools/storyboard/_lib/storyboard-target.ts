import {
  DEFAULT_STORYBOARD_DESTINATION,
  getStoryboardDestination,
  type StoryboardDestinationId,
} from '@/lib/storyboard-destinations';
import type { StoryboardTargetModel } from './storyboard-prompt';

import { validBoardJobId } from '@/lib/storyboard-sequence';
import { validStoryboardCuts } from '@/lib/storyboard-timing';

// This legacy metadata key is still part of the signed image estimate. Only
// explicitly buying the opening-frame bundle should ever change it to "kling".
export function storyboardLaunchOptions(search: string): {
  bundle: StoryboardTargetModel;
  destination: StoryboardDestinationId;
  example: boolean;
  rescue?: true;
  portrait?: true;
  cuts?: number[];
  jobId?: string;
} {
  const params = new URLSearchParams(search);
  const target = params.get('target');
  const jobId = params.get('job');
  const example = !jobId && params.get('example') === 'high-tide';
  const cuts = params.get('cuts')?.slice(0, 60).split(',').map(Number);
  return {
    bundle: target === 'kling' ? 'kling' : 'seedance',
    destination: (getStoryboardDestination(target) ?? DEFAULT_STORYBOARD_DESTINATION).id,
    ...(validBoardJobId(jobId) && { jobId }),
    example,
    ...(example && params.get('orientation') === 'portrait' && { portrait: true as const }),
    ...(example && params.get('revision') === 'rescue' && { rescue: true as const }),
    ...(example && validStoryboardCuts(6, 10, cuts) ? { cuts } : {}),
  };
}

/** Only the existing Activity job selector belongs on a private return link.
 * Create receives the script and original separately through its scoped, single-use intent. */
export function replaceStoryboardJob(jobId: string | null) {
  const url = new URL(window.location.href);
  if (validBoardJobId(jobId)) {
    url.searchParams.delete('cuts');
    url.searchParams.delete('example');
    url.searchParams.delete('revision');
    url.searchParams.delete('orientation');
    url.searchParams.set('job', jobId);
  } else {
    url.searchParams.delete('job');
  }
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
}
