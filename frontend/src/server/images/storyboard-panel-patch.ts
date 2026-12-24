import sharp from 'sharp';
import { query } from '@/lib/db';
import { normalizeMediaUrl } from '@/lib/media';
import { getStorageObjectBuffer, ownedMediaStorageKeyForUrl } from '@/server/storage';
import { validateGptImage26Dimensions } from '@/lib/image/gptImage26Dimensions';
import { isGridCount, storyboardGridFromSize } from '@/lib/storyboard-grid';
import { validBoardJobId, validStoryboardPanels } from '@/lib/storyboard-sequence';
import { findCommittedStoryboardOriginals, storyboardDigest } from './openai-image-references';
import { storyboardPanelInteriors } from './storyboard-panel-gutters';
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
  const { cells, columns, rows } = storyboardGridFromSize(count, width, height);
  const { render } = patch;
  // A retry uses the layout pinned on the private receipt, even if the
  // editor's choice of output shape changes in a future release.
  const sourceImage = sharp(replacement, { limitInputPixels });
  if (render) {
    const meta = await sourceImage.metadata();
    if (!validateGptImage26Dimensions(render) || render.width !== meta.width || render.height !== meta.height ||
        !Number.isSafeInteger(render.columns) || !Number.isSafeInteger(render.rows) ||
        render.columns < 1 || render.rows < 1 || render.rows * render.columns !== panels.length) {
      throw new Error('Unusable storyboard selection layout.');
    }
  }
  const interior = render && storyboardPanelInteriors(base.data, width, height, columns, rows);
  const pixels = render ? undefined : await sourceImage.resize(width, height, { fit: 'fill' })
    .toColourspace('srgb').ensureAlpha().raw().toBuffer();
  for (const [i, number] of panels.entries()) {
    const { x, y } = cells[number - 1];
    const slot = interior?.(x, y);
    const left = slot?.left ?? Math.round(x * width / columns);
    const top = slot?.top ?? Math.round(y * height / rows);
    const w = slot?.width ?? Math.round((x + 1) * width / columns) - left;
    const h = slot?.height ?? Math.round((y + 1) * height / rows) - top;
    let tile = pixels;
    if (render) {
      const col = i % render.columns;
      const row = Math.floor(i / render.columns);
      const u = Math.round(col * render.width / render.columns);
      const v = Math.round(row * render.height / render.rows);
      // Crop BEFORE resampling. This prevents edge colors from leaking
      // between two replacement frames, even for nonadjacent panels.
      tile = await sourceImage.clone().extract({
        left: u, top: v, width: Math.round((col + 1) * render.width / render.columns) - u,
        height: Math.round((row + 1) * render.height / render.rows) - v,
      }).resize(w, h, { fit: 'cover', position: 'centre' }).toColourspace('srgb').ensureAlpha().raw().toBuffer();
    }
    if (!tile) throw new Error('Missing storyboard replacement.');
    for (let row = 0; row < h; row++) {
      const start = ((row + top) * width + left) * 4;
      const offset = render ? row * w * 4 : start;
      tile.copy(base.data, start, offset, offset + w * 4);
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
