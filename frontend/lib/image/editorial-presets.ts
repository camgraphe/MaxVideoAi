import klingImageRecipes from '../../config/model-kling-image-4-recipes.json';
import startFrames from '../../config/model-cinematic-start-frames.json';
import { listSeedreamEditorialImages } from '../seedream-editorial-images';
import { listNanoBanana3EditorialImages } from '../nano-banana-3-editorial-images';
import type { PublicModelQuoteInput } from '../pricing-public-model-contract';

/** Public examples are selected by ID, never by caller-supplied prompts or reference URLs. */
export function getImageEditorialPreset(engineId: string, exampleId: string, origin = 'https://maxvideoai.com') {
  const nanoBanana3Images = listNanoBanana3EditorialImages(engineId);
  const images = nanoBanana3Images.length ? nanoBanana3Images : listSeedreamEditorialImages(engineId);
  const image = images.find(item => item.id === exampleId);
  if (image) {
    const sourceIds = 'references' in image ? image.references.map(source => source.id) : image.sourceImageId ? [image.sourceImageId] : [];
    const references = sourceIds.flatMap(id => {
      const source = images.find(item => item.id === id);
      return source ? [new URL(source.original.url, origin).href] : [];
    });
    const quoteInput: PublicModelQuoteInput = { modelId: engineId, mode: image.settings.mode, durationSec: 1,
      resolution: image.settings.resolution, aspectRatio: image.settings.aspectRatio, referenceImageCount: references.length };
    return {
      quoteInput,
      snapshot: { schemaVersion: 1, surface: 'image', engineId, inputMode: image.settings.mode, prompt: image.prompt,
        core: { ...image.settings }, refs: { imageUrls: references } },
    };
  }
  if (engineId === klingImageRecipes.modelSlug) {
    const recipe = klingImageRecipes.recipes.find(item => item.id === exampleId);
    if (!recipe) return null;
    const { mode, prompt, resolution, aspectRatio, numImages } = recipe;
    if (mode !== 't2i' && mode !== 'i2i') return null;
    const quoteInput: PublicModelQuoteInput = { modelId: engineId, mode, durationSec: 1,
      resolution, aspectRatio, quantity: numImages, referenceImageCount: 0 };
    return {
      quoteInput,
      snapshot: { schemaVersion: 1, surface: 'image', engineId, inputMode: mode, prompt,
        core: { resolution, aspectRatio, numImages }, refs: { imageUrls: [] as string[] } },
    };
  }
  if (engineId !== 'gpt-image-2-6-sunburst') return null;
  const frame = startFrames.find(item => item.id === exampleId && item.sourceEngineId === engineId);
  if (!frame) return null;
  const customImageSize = { width: frame.original.width, height: frame.original.height };
  const quoteInput: PublicModelQuoteInput = { modelId: engineId, mode: 't2i', durationSec: 1, resolution: 'custom',
    quality: 'max', customImageSize, referenceImageCount: 0 };
  return {
    quoteInput,
    snapshot: { schemaVersion: 1, surface: 'image', engineId, inputMode: 't2i', prompt: frame.prompt,
      core: { numImages: 1, resolution: 'custom', customImageSize, quality: 'max', complexity: 'high', outputFormat: 'png' },
      refs: { imageUrls: [] as string[] } },
  };
}

export function imageEditorialPresetHref(engineId: string, exampleId: string, locale: string) {
  return `/app/image?${new URLSearchParams({ engine: engineId, example: exampleId, lang: locale })}`;
}
