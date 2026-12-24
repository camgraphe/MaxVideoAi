import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { GridCount } from '@/lib/storyboard-grid';
import { storyboardIllustration, type StoryboardIllustration } from '@/lib/storyboard-sample-sheet';

/** This is the same public asset that the author explicitly opened. It
 * cannot be replaced with a remote URL, a user path or a library object. */
export async function readStoryboardIllustration(count: GridCount, portrait: boolean, part: StoryboardIllustration) {
  const { src } = storyboardIllustration(count, portrait, part);
  for (const root of ['public', 'frontend/public']) {
    const bytes = await readFile(join(process.cwd(), root, src)).catch(() => undefined);
    // The pixel-preserving 9:16 revision is a lossless WebP. This limit
    // applies only to these bundled files, inside the shared 16 MiB budget.
    if (bytes?.length && bytes.length <= 3 * 1024 * 1024) return 'data:image/webp;base64,' + bytes.toString('base64');
  }
  // An unavailable public illustration should never be reported as seen.
  return undefined;
}
