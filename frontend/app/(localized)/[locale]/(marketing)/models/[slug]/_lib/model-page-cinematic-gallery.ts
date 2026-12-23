import { findGalleryVideoPreset } from '@/lib/video/gallery-presets';
import { getPublicWatchIdentity } from '@/lib/public-watch-identities';
import { buildVideoWatchPath } from '@/lib/video-seo-canonical';
import type { ModelExamplesGalleryItem } from './model-page-examples-view-model';
import { cinematicVideoPromptLinks } from './model-page-workflow-proofs';
import type { AppLocale } from '@/i18n/locales';
import type { CinematicPresentation } from './model-page-cinematic-data';

export type CinematicGalleryItem = Pick<ModelExamplesGalleryItem,
  'id' | 'href' | 'posterUrl' | 'alt' | 'title' | 'aspectRatio' | 'prompt' | 'videoUrl'
> & {
  metadata: string;
  creation?: { href: string; refineHref: string };
  hasAudio?: boolean;
};

export function selectCinematicExampleItems(presentation: CinematicPresentation, items: ModelExamplesGalleryItem[], excludedJobId?: string) {
  return items.filter(item => item.id !== excludedJobId
    && !presentation.inlineFilmIds?.includes(item.id)
    && !presentation.media?.publicProofs?.some(proof => proof.jobId === item.id || proof.exampleVideoId === item.id));
}

/** Curation still owns membership; this only enriches the already selected cards. */
export function buildCinematicGalleryItems(items: ModelExamplesGalleryItem[], modelSlug: string, locale?: AppLocale): CinematicGalleryItem[] {
  return items.map(item => {
    const preset = item.prompt ? findGalleryVideoPreset(modelSlug, item.prompt) : null;
    const release = getPublicWatchIdentity(item.id);
    const rawPath = `/video/${encodeURIComponent(item.id)}`;
    const path = item.href.split(/[?#]/, 1)[0];
    const watchPath = buildVideoWatchPath(item.id);
    const watchLink = release && (path === rawPath || path === watchPath)
      ? { href: watchPath + item.href.slice(path.length), alt: release.title }
      : {};
    let creation: { href: string; refineHref: string } | undefined;
    if (item.recreateHref) {
      const entry = new URL(item.recreateHref, 'https://maxvideoai.com');
      entry.searchParams.set('lang', locale ?? entry.searchParams.get('lang') ?? 'en');
      if (preset) {
        entry.searchParams.delete('from');
        entry.searchParams.delete('job');
        creation = cinematicVideoPromptLinks(entry.pathname + entry.search, preset.id);
      } else {
        const href = entry.pathname + entry.search;
        entry.searchParams.set('assistant', 'milo');
        entry.searchParams.set('refine', 'example');
        creation = { href, refineHref: entry.pathname + entry.search };
      }
    }
    return { ...item, title: release?.title ?? preset?.title ?? item.title, creation,
      ...watchLink,
      metadata: [item.durationLabel, preset?.resolution, item.aspectRatio].filter(Boolean).join(' · ') };
  });
}
