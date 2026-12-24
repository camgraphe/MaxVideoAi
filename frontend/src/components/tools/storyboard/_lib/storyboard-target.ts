import {
  getStoryboardDestination,
  type StoryboardPreset,
} from '@/lib/storyboard-destinations';

import { validBoardJobId } from '@/lib/storyboard-sequence';
import { validStoryboardCuts } from '@/lib/storyboard-timing';

// A deep link may preselect a video preset. It cannot change the image
// order or add a second billable operation, including legacy ?target=kling.
export function storyboardLaunchOptions(search: string): {
  destination: StoryboardPreset;
  example: boolean;
  feature?: true;
  sampleNumber?: 2 | 3;
  rescue?: true;
  portrait?: true;
  cuts?: number[];
  jobId?: string;
} {
  const params = new URLSearchParams(search);
  const target = params.get('target');
  const jobId = params.get('job');
  const example = !jobId && params.get('example') === 'high-tide';
  const feature = example && params.get('film') === '45';
  const page = params.get('board');
  const cuts = params.get('cuts')?.slice(0, 60).split(',').map(Number);
  return {
    destination: getStoryboardDestination(target)?.id ?? (feature ? 'happywan' : 'universal'),
    ...(feature && { feature: true as const }),
    ...(feature && (page === '2' || page === '3') && { sampleNumber: page === '2' ? 2 as const : 3 as const }),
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
  if (validBoardJobId(jobId) || !jobId) {
    url.searchParams.delete('film');
    url.searchParams.delete('board');
    url.searchParams.delete('cuts');
    url.searchParams.delete('example');
    url.searchParams.delete('revision');
    url.searchParams.delete('orientation');
  }
  if (validBoardJobId(jobId)) {
    url.searchParams.set('job', jobId);
  } else {
    url.searchParams.delete('job');
  }
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
}
