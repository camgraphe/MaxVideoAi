import type { AppLocale } from '@/i18n/locales';
import { filterPublicCurrentModelSlugs } from '@/config/model-runtime';
import { normalizeEngineId } from '@/lib/engine-alias';
import { galleryWatchPath } from '@/lib/examples/gallery-watch-path';
import { recordedMarketingWatchRecipe, readPublicMarketingWatchReferences } from '@/server/marketing-media/public-watch-references';
import { isLocalPublicExamplesEnabled } from '@/server/local-public-examples';
import { getPublicVideosByIds, getSeoVideosByIds, type GalleryVideo } from '@/server/videos';
import { referenceImageDescription } from './reference-image-descriptions';
import { BEST_FOR_SCENES } from './best-for-scenes';
import { ENGINE_BY_SLUG, type ExamplePreviewPick, type RankedPick, type ReferenceAsset } from './best-for-detail-config';

type PreviewVideo = Pick<GalleryVideo, 'engineId' | 'thumbUrl' | 'videoUrl'>;
export function getExamplesSlug(pick: RankedPick) { return pick.engine?.family ?? pick.slug; }

/** No sibling-model or stale hard-coded poster fallback. */
export function pickModelSpecificPreviewThumb(pick: RankedPick, videos: PreviewVideo[]): string | null {
  return videos.find(video => matchesModel(pick, video) && video.videoUrl && video.thumbUrl)?.thumbUrl ?? null;
}
function matchesModel(pick: Pick<RankedPick, 'slug' | 'engine'>, video: PreviewVideo) {
  const model = normalizeEngineId(video.engineId)?.toLowerCase();
  return Boolean(model && [pick.slug, pick.engine?.engineId].some(id => id && normalizeEngineId(id)?.toLowerCase() === model));
}
export function selectBestForScenes(picks: RankedPick[], videos: Map<string, GalleryVideo>, locale: AppLocale, usecase: string): ExamplePreviewPick[] {
  const candidates = BEST_FOR_SCENES.flatMap(scene => {
    if (usecase && !scene.usecases.includes(usecase)) return [];
    const pick = picks.find(candidate => candidate.slug === scene.model);
    const video = videos.get(scene.id);
    if (usecase === '4k-video' && (!video || !is4k(video))) return [];
    if (!pick || !video || video.visibility !== 'public' || video.indexable !== true || !matchesModel(pick, video) || !video.videoUrl || !video.thumbUrl) return [];
    return [{ pick, scene, video }];
  }).sort((a, b) => a.pick.rank - b.pick.rank);
  const selected = candidates.filter((candidate, index) => candidates.findIndex(other => other.pick.slug === candidate.pick.slug) === index);
  // The reference examples are a comparison between models. Leave a slot empty
  // if only one or two distinct engines have a current, public example.
  if (usecase !== 'reference-to-video') selected.push(...candidates.filter(candidate => !selected.includes(candidate)));
  const origin = isLocalPublicExamplesEnabled() ? 'https://maxvideoai.com' : '';
  return selected.slice(0, 3).map(({ pick, scene, video }) => ({
    ...pick, examplesSlug: getExamplesSlug(pick), heroThumbUrl: video.thumbUrl,
    example: { id: video.id, watchPath: origin + galleryWatchPath(video.id, scene.watchSlug), videoUrl: video.videoUrl!, poster: video.thumbUrl!, duration: video.durationSec,
      title: scene.title[locale], watchFor: scene.watchFor[locale] },
  }));
}
export type RelatedFilm = { href: string; title: string; model: string };

export async function resolveGuideScenes(picks: RankedPick[], locale: AppLocale, usecase: string) {
  // Retain links to the previous selection without attributing them to the new models.
  const referenceGuide = usecase === 'reference-to-video';
  const related = BEST_FOR_SCENES.filter(scene => scene.alsoWatch?.includes(usecase));
  const eligible = new Set(filterPublicCurrentModelSlugs(related.map(scene => scene.model)));
  const ids = BEST_FOR_SCENES.filter(scene =>
    ((!usecase || scene.usecases.includes(usecase)) && picks.some(pick => pick.slug === scene.model))
    || related.includes(scene)
  ).map(scene => scene.id);
  try {
    // The local snapshot is available only in development without a database.
    const videos = isLocalPublicExamplesEnabled() ? await getPublicVideosByIds(ids) : await getSeoVideosByIds(ids);
    const featured = selectBestForScenes(picks, videos, locale, usecase);
    if (referenceGuide && !isLocalPublicExamplesEnabled()) {
      // Only the watch reader can grant access to copied inputs. Never infer
      // sources from the prompt or expose arbitrary job input URLs.
      await Promise.all(featured.map(async pick => {
        const video = pick.example && videos.get(pick.example.id);
        if (!video) return;
        try {
          const inputs = await readPublicMarketingWatchReferences(video, recordedMarketingWatchRecipe(video));
          pick.referenceAssets = inputs.flatMap<ReferenceAsset>(({ kind, url }) => {
            if (kind === 'image') return [{ kind, url, alt: referenceImageDescription(url, locale) }];
            return kind === 'audio' ? [{ kind, url }] : [];
          });
        } catch {
          // A reference outage must not remove the independently public film.
          pick.referenceAssets = [];
        }
      }));
    }
    const displayed = new Set(featured.map(pick => pick.example?.id));
    const more = related.flatMap(scene => {
      if (!eligible.has(scene.model) || displayed.has(scene.id)) return [];
      const video = videos.get(scene.id);
      const engine = ENGINE_BY_SLUG.get(scene.model);
      if (!video?.videoUrl || !video.thumbUrl || !engine || video.visibility !== 'public' || video.indexable !== true
        || !matchesModel({ slug: scene.model, engine }, video)) return [];
      if (usecase === '4k-video' && !is4k(video)) return [];
      const origin = isLocalPublicExamplesEnabled() ? 'https://maxvideoai.com' : '';
      return [{ href: origin + galleryWatchPath(video.id, scene.watchSlug),
        title: scene.title[locale], model: engine.marketingName }];
    });
    return { featured, more };
  } catch {
    return { featured: [], more: [] };
  }
}

function is4k(video: GalleryVideo) {
  const width = video.outputWidth ?? 0;
  const height = video.outputHeight ?? 0;
  return Math.max(width, height) >= 3840 && Math.min(width, height) >= 2160;
}

export async function resolveExamplePreviewPicks(picks: RankedPick[], locale: AppLocale = 'en', usecase = ''): Promise<ExamplePreviewPick[]> {
  return (await resolveGuideScenes(picks, locale, usecase)).featured;
}
