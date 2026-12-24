import sharp from 'sharp';
import { z } from 'zod';
import type { query } from '@/lib/db';
import { normalizeMediaUrl } from '@/lib/media';
import { canonicalMediaAssetFields } from '@/lib/media-identity';
import { isGridCount } from '@/lib/storyboard-grid';
import { storyboardOpeningCrop } from '@/lib/storyboard-opening';
import { validBoardJobId } from '@/lib/storyboard-sequence';
import { getStorageObjectBuffer, ownedMediaStorageKeyForUrl } from '@/server/storage';
import { loadStoredImageUploadRouteAsset, storeImageUpload } from '@/server/uploads/store-image-upload';
import { readStoryboardSource } from './storyboard-source';

type Dependencies = {
  queryFn?: typeof query;
  readOriginalFn?: typeof getStorageObjectBuffer;
  ownedKeyFn?: typeof ownedMediaStorageKeyForUrl;
  storeFn?: typeof storeImageUpload;
  loadFn?: typeof loadStoredImageUploadRouteAsset;
};

const frameSchema = z.object({ jobId: z.string().refine(validBoardJobId) }).strict();

/** This is an explicit export of an existing image. No provider, job,
 * pricing or wallet operation. Reuse the account's normal image dedupe. */
export async function exportStoryboardOpening(userId: string, input: unknown, signal: AbortSignal, deps: Dependencies = {}) {
  const { jobId } = frameSchema.parse(input);
  const source = await readStoryboardSource(userId, jobId, deps.queryFn);
  if (!source) return { status: 404 };
  const { draft, url } = source;
  if (draft.layout !== 'visual' || !draft.frameCount || !isGridCount(draft.frameCount)) return { status: 422 };
  const key = (deps.ownedKeyFn ?? ownedMediaStorageKeyForUrl)({ url: normalizeMediaUrl(url) ?? url, userId });
  if (!key) return { status: 404 };
  const original = await (deps.readOriginalFn ?? getStorageObjectBuffer)(key, {
    maxBytes: 25 * 1024 * 1024, signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
  });
  const image = sharp(original, { limitInputPixels: 8_294_400 });
  const geometry = storyboardOpeningCrop(await image.metadata(), draft.frameCount, draft.orientation === 'portrait');
  if (!geometry) return { status: 422 };
  const { crop, output, enlarged } = geometry;
  const frame = image.extract(crop);
  if (enlarged) frame.resize(output.width, output.height);
  const bytes = await frame.png().toBuffer();
  signal.throwIfAborted();
  const current = await readStoryboardSource(userId, jobId, deps.queryFn);
  if (current?.url !== url || current.prompt !== source.prompt) return { status: 409 };
  const stored = await (deps.storeFn ?? storeImageUpload)({
    userId, bytes, declaredMime: 'image/png', fileName: 'storyboard-opening.png', signal,
  });
  const asset = await (deps.loadFn ?? loadStoredImageUploadRouteAsset)({ userId, assetId: stored.assetId });
  const { ref } = canonicalMediaAssetFields(asset.canonicalAssetId, 'image');
  if (!ref || !asset.url || asset.url === source.url || asset.width !== output.width || asset.height !== output.height) {
    return { status: 422 };
  }
  return { status: 200, frame: { ref, url: asset.url, thumbUrl: asset.thumbUrl, ...output } };
}
