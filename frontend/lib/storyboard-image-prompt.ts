import { VISUAL_BOARD_MARKER } from './storyboard-grid';
import { SHOT_TIMING_KEY } from './storyboard-timing';

/**
 * Project the internal, backwards-compatible shot plan to the image model.
 * Never send our clocks or soundtrack as part of the clean image request.
 * User-authored art directions stay intact. The optional old worksheet still
 * uses its explicitly requested dialogue row, but has no time column.
 */
export function storyboardImagePrompt(plan: string) {
  const lines = plan.split('\n');
  const clean = lines.includes(VISUAL_BOARD_MARKER);
  return lines
    .filter(line => !line.startsWith(SHOT_TIMING_KEY + ':') && !/^Shot \d+ sound:/.test(line)
      && !(clean && line.startsWith('Dialogue/audio direction:')))
    .map((line, index) => !index ? line.replace(/reference image for a \d+s AI video\./, 'reference image for an AI video.') : line)
    .join('\n');
}
