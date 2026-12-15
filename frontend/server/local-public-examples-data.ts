import { parsePublicKeyframeRecipe, buildPublicKeyframeSettingsSnapshot } from '@/lib/public-keyframe-demo';
import { galleryWatchPath } from '@/lib/examples/gallery-watch-path';
import { normalizeEngineId } from '@/lib/engine-alias';
import { isDiscoverableExampleEngine } from '@/lib/examples/discovery';
import type { GalleryVideo } from './videos-normalization';
import { resolveGalleryHoverPreview } from './gallery-hover-preview-source';
import { buildExampleVersionSamples, paginateGalleryVideos, sortVideosByPreference, type ExampleSort } from './videos-examples';

export type PublicExampleCard = {
  id: string; engineIconId: string; engineLabel: string; promptFull?: string; prompt: string;
  rawPosterUrl?: string; videoUrl?: string; previewVideoUrl?: string; aspectRatio?: string;
  outputWidth?: number; outputHeight?: number;
  durationSec: number; hasAudio: boolean; priceLabel?: string | null;
};
export type PublicExamplesSnapshot = {
  version: 1; source: 'https://maxvideoai.com/api/examples' | 'local-generated-review'; capturedAt: string;
  cards: Record<string, PublicExampleCard>;
  feeds: Record<string, { playlist: string[]; 'date-desc': string[] }>;
  /** Optional recipes captured from the anonymous public video reader, never inferred from cards. */
  keyframeRecipes?: Record<string, unknown>;
};

export function canUseLocalPublicExamples(env: NodeJS.ProcessEnv): boolean {
  return env.NODE_ENV === 'development' && env.MAXVIDEOAI_PUBLIC_EXAMPLES_SNAPSHOT === '1' && !env.DATABASE_URL?.trim() && !env.VERCEL;
}

// A public ID can redirect to a watch slug even in a database-free review.
// Only match cards already present in the opt-in local capture.
export function localWatchCard({ cards }: PublicExamplesSnapshot, id: string) {
  if (Object.prototype.hasOwnProperty.call(cards, id)) return cards[id];
  const target = '/video/' + encodeURIComponent(id);
  return Object.values(cards).find(card => galleryWatchPath(card.id) === target);
}

export function publicCardToVideo(card: PublicExampleCard): GalleryVideo {
  const usd = card.priceLabel?.match(/^\$([\d,]+)\.(\d{2})$/);
  return {
    id: card.id, userId: null, engineId: card.engineIconId, engineLabel: card.engineLabel,
    prompt: card.promptFull ?? card.prompt, promptExcerpt: card.prompt,
    thumbUrl: card.rawPosterUrl, videoUrl: card.videoUrl, previewVideoUrl: card.previewVideoUrl,
    hoverPreviewVideoUrl: resolveGalleryHoverPreview(card.videoUrl, null),
    aspectRatio: card.aspectRatio, outputWidth: card.outputWidth, outputHeight: card.outputHeight, durationSec: card.durationSec, hasAudio: card.hasAudio,
    // The public cards do not expose creation dates, owner IDs or input settings.
    createdAt: '', visibility: 'public', indexable: true, canUpscale: false,
    finalPriceCents: usd ? Number(usd[1].replaceAll(',', '')) * 100 + Number(usd[2]) : null,
    currency: usd ? 'USD' : null,
  };
}

export function selectLocalPublicExamples(snapshot: PublicExamplesSnapshot, family: string, sort: ExampleSort, limit: number, offset: number, includeVersionSamples = false) {
  const feed = snapshot.feeds[family];
  if (!feed) return paginateGalleryVideos([], limit, offset);
  const ids = sort === 'playlist' ? feed.playlist : sort === 'date-asc' ? [...feed['date-desc']].reverse() : feed['date-desc'];
  const videos = ids.flatMap(id => snapshot.cards[id] ? [publicCardToVideo(snapshot.cards[id])] : [])
    .filter(video => family || isDiscoverableExampleEngine(video.engineId));
  // Preserve captured date ordering instead of inventing missing timestamps.
  const sorted = sort.startsWith('date-') || sort === 'playlist' ? videos : sortVideosByPreference(videos, sort);
  return { ...paginateGalleryVideos(sorted, limit, offset), ...(includeVersionSamples ? { versionSamples: buildExampleVersionSamples(sorted) } : {}) };
}

export function selectLocalModelExamples(snapshot: PublicExamplesSnapshot, modelSlug: string, limit = 200) {
  const canonical = normalizeEngineId(modelSlug)?.toLowerCase();
  return Object.values(snapshot.cards)
    .filter(card => normalizeEngineId(card.engineIconId)?.toLowerCase() === canonical)
    .slice(0, Math.max(0, limit))
    .map(publicCardToVideo);
}

/** Match a separately captured public recipe; never infer references from a card. */
export function publicCardWithKeyframeRecipeToVideo(card: PublicExampleCard | undefined, input: unknown): GalleryVideo | null {
  const recipe = parsePublicKeyframeRecipe(input);
  if (!card || !recipe) return null;
  const video = publicCardToVideo(card);
  if (recipe.jobId !== card.id || recipe.engineId !== video.engineId || recipe.prompt !== video.prompt || recipe.durationSec !== video.durationSec) return null;
  return { ...video, settingsSnapshot: buildPublicKeyframeSettingsSnapshot(recipe) };
}
