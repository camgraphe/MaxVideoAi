import sharp from 'sharp';
import { query } from '@/lib/db';
import { normalizeMediaUrl } from '@/lib/media';
import { getStorageObjectBuffer, ownedMediaStorageKeyForUrl } from '@/server/storage';
import { isGridCount, storyboardGrid } from '@/lib/storyboard-grid';
import { validBoardJobId, validStoryboardPanels } from '@/lib/storyboard-sequence';
import { findCommittedStoryboardOriginals, storyboardDigest } from './openai-image-references';
import type { StoryboardPanelPatch } from './storyboard-operation';

type Dependencies = {
  queryFn?: typeof query;
  readOriginalFn?: typeof getStorageObjectBuffer;
  ownedKeyFn?: typeof ownedMediaStorageKeyForUrl;
};

const limitInputPixels = 8_294_400;

/** Both images are decoded to the same raw pixel representation. Copy only selected rectangles.
 * Integer edges partition every possible canvas exactly, including legacy non-divisible sizes. */
export async function applyStoryboardPatch(source: Buffer, replacement: Buffer, patch: StoryboardPanelPatch): Promise<Buffer> {
  const { count, panels, width, height } = patch;
  if (!isGridCount(count) || !validStoryboardPanels(panels, count) || storyboardDigest(source) !== patch.digest ||
    !Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 4 || height < 4 ||
    width * height > limitInputPixels) throw new Error('Invalid storyboard patch source.');
  const base = await sharp(source, { limitInputPixels }).toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (base.info.width !== width || base.info.height !== height || base.info.channels !== 4) {
    throw new Error('The storyboard geometry has changed.');
  }
  const pixels = await sharp(replacement, { limitInputPixels }).resize(width, height, { fit: 'fill' })
    .toColourspace('srgb').ensureAlpha().raw().toBuffer();
  const { cells, columns, rows } = storyboardGrid(count, height > width);
  for (const number of panels) {
    const { x, y } = cells[number - 1];
    const left = Math.round(x * width / columns);
    const right = Math.round((x + 1) * width / columns);
    const top = Math.round(y * height / rows);
    const bottom = Math.round((y + 1) * height / rows);
    for (let row = top; row < bottom; row++) {
      const start = (row * width + left) * 4;
      pixels.copy(base.data, start, start, (row * width + right) * 4);
    }
  }
  return sharp(base.data, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

/** Recovery always resolves the same owner's original again. Never publish an uncomposited edit. */
export async function recoverStoryboardPatch(userId: string, patch: StoryboardPanelPatch, replacement: Buffer,
  deps: Dependencies = {}): Promise<Buffer> {
  if (!validBoardJobId(patch.parentJobId)) throw new Error('Invalid storyboard parent.');
  const originals = await findCommittedStoryboardOriginals(userId, null, deps.queryFn ?? query, patch.parentJobId);
  const url = originals.length === 1 && originals[0].url;
  const key = url && (deps.ownedKeyFn ?? ownedMediaStorageKeyForUrl)({ url: normalizeMediaUrl(url) ?? url, userId });
  if (!key) throw new Error('The original storyboard is unavailable.');
  const source = await (deps.readOriginalFn ?? getStorageObjectBuffer)(key, { maxBytes: 25 * 1024 * 1024, signal: AbortSignal.timeout(15_000) });
  return applyStoryboardPatch(source, replacement, patch);
}
