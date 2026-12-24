import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { GridCount } from '@/lib/storyboard-grid';
import { storyboardIllustration, type StoryboardIllustration } from '@/lib/storyboard-sample-sheet';

// Keep the directory and filename prefix static in both reads. Tracing a
// dynamic root from cwd bundles the entire site into every importing route.
const SHEET_PREFIX = '/assets/tools/atelier-v1/high-tide-';

/** Only the local illustration selected in the editor can be sent to Milo. */
export async function readStoryboardIllustration(count: GridCount, portrait: boolean, part: StoryboardIllustration) {
  const { src } = storyboardIllustration(count, portrait, part);
  const suffix = src.slice(SHEET_PREFIX.length);
  if (!src.startsWith(SHEET_PREFIX) || !/^[a-z0-9-]+\.webp$/.test(suffix)) return undefined;

  const bytes = await readFile(join(process.cwd(), 'public' + SHEET_PREFIX + suffix))
    .catch(() => readFile(join(process.cwd(), 'frontend/public' + SHEET_PREFIX + suffix)))
    .catch(() => undefined);
  // Lossless revisions have a 3 MiB allowance inside the shared 16 MiB budget.
  if (!bytes?.length || bytes.length > 3 * 1024 * 1024) return undefined;
  return 'data:image/webp;base64,' + bytes.toString('base64');
}
