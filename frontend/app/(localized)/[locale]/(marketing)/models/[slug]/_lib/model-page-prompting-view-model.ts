import type { AppLocale } from '@/i18n/locales';
import type { ExampleGalleryVideo } from '@/components/examples/ExamplesGalleryGrid';
import type { Mode } from '@/types/engines';

import type { FeaturedMedia } from './model-page-media';
import type { CinematicAsset, CinematicPresentation } from './model-page-cinematic-data';
import type { ModelPromptingContent } from './model-page-prompting-content';
import type { ModelPromptingDemoPromptSource } from './model-page-prompting-prompt-source';
import { getCinematicIllustration } from './model-page-cinematic-illustrations';
import {
  getModelPromptingUiCopy,
  type ModelPromptingUiCopy,
} from './model-page-prompting-ui-copy';

type PromptingTab = ModelPromptingContent['tabs'][number] & {
  exampleLinks?: { exampleHref: string | null; usePromptHref: string | null };
  video?: { src: string; poster: string; audio: boolean };
};

export type ModelPromptingViewModel = {
  id: string;
  section: ModelPromptingContent['section'];
  recipe?: ModelPromptingContent['recipe'];
  promptFilm?: CinematicAsset;
  tabs: {
    items: PromptingTab[];
    notesById: Record<string, string>;
    exampleHref: string | null;
    usePromptHref: string | null;
  };
  globalPrinciples: string[];
  engineWhy: string[];
  referenceWorkflows: Array<{ title: string; body: string }>;
  defaultPresentation: {
    locale: AppLocale;
    mode: 'image' | 'video';
    supportsAudio: boolean;
    demo: {
      media: FeaturedMedia;
      label: string;
      audioBadgeLabel: string;
      altContext: string;
      promptLabel: string | undefined;
      promptLines: string[];
    } | null;
  };
  demo: {
    title: string;
    promptLabel: string;
    prompt: string;
    notes: string[];
    summary: NonNullable<ModelPromptingContent['demo']>['summary'] | null;
    modeLabel: string;
    outputLabel: string;
    durationLabel: string;
    aspectLabel: string;
    audioChipLabel: string;
    alt: string;
    posterSrc: string | null;
    videoSrc: string | null;
    fullHref: string | null;
    illustration?: ReturnType<typeof getCinematicIllustration> & { alt: string; credit: string };
  } | null;
  imageExamples: (NonNullable<ModelPromptingContent['imageExamples']> & {
    workspaceHref: string | null;
  }) | null;
  ui: ModelPromptingUiCopy;
};

export type BuildModelPromptingViewModelInput = {
  content: ModelPromptingContent;
  cinematic?: CinematicPresentation | null;
  locale: AppLocale;
  engineId: string;
  modelSlug: string;
  appGenerationEnabled: boolean;
  imageAnchorId: string;
  isVideoEngine: boolean;
  isImageEngine: boolean;
  supportsNativeAudio: boolean;
  demoPromptSource: ModelPromptingDemoPromptSource;
  defaultDemoPromptSource: ModelPromptingDemoPromptSource;
  demoMedia: FeaturedMedia | null;
  galleryVideos?: Array<Pick<ExampleGalleryVideo, 'id' | 'promptFull' | 'videoUrl' | 'href' | 'recreateHref'>>;
  defaultDemoPresentation: {
    audioBadgeLabel: string;
    altContext: string;
  };
  referenceWorkflows: Array<{ title: string; body: string }>;
};

const FALLBACK_DURATION_SECONDS = 8;
const FALLBACK_ASPECT_RATIO = '16:9';

function formatMediaDuration(media: FeaturedMedia | null, locale: AppLocale): string {
  const duration = typeof media?.durationSec === 'number'
    ? media.durationSec
    : FALLBACK_DURATION_SECONDS;
  return locale === 'fr' || locale === 'es' ? `${duration} s` : `${duration}s`;
}

function resolveMediaAspect(media: FeaturedMedia | null): string {
  const aspectRatio = media?.aspectRatio?.trim();
  return aspectRatio || FALLBACK_ASPECT_RATIO;
}

function resolveAudioChipLabel(
  input: BuildModelPromptingViewModelInput,
  presentation: NonNullable<ModelPromptingContent['demo']>['presentationOverrides'],
  ui: ModelPromptingUiCopy,
): string {
  if (presentation.audioChipLabel) return presentation.audioChipLabel;

  switch (presentation.audioChipMode) {
    case 'on':
      return ui.audioOn;
    case 'off':
      return ui.audioOff;
    case 'silent':
      return ui.silent;
    case 'supported':
      if (input.demoMedia) return input.demoMedia.hasAudio ? ui.audioOn : ui.audioOff;
      return input.supportsNativeAudio ? ui.audioOn : ui.audioOff;
    case 'media':
      return input.demoMedia?.hasAudio ? ui.audioOn : ui.audioOff;
  }
}

function buildDemoViewModel(
  input: BuildModelPromptingViewModelInput,
  demo: NonNullable<ModelPromptingContent['demo']>,
  ui: ModelPromptingUiCopy,
): NonNullable<ModelPromptingViewModel['demo']> {
  const presentation = demo.presentationOverrides;
  const mediaPrompt = input.demoPromptSource === 'media'
    ? input.demoMedia?.prompt?.trim()
    : null;
  const usesReviewedMedia = Boolean(mediaPrompt);
  const mediaLabel = input.demoMedia?.label?.trim();
  const matchesEditorialRecipe = mediaPrompt === demo.prompt;
  const title = usesReviewedMedia && mediaLabel && !matchesEditorialRecipe ? mediaLabel : demo.title;
  const mediaModeLabels: Partial<Record<Mode, string>> = {
    t2v: ui.textToVideo,
    i2v: ui.imageToVideo,
    ref2v: ui.referenceToVideo,
    v2v: ui.videoToVideo,
  };
  const mediaMode = input.demoMedia?.generationMode;

  return {
    title,
    promptLabel: demo.promptLabel,
    prompt: mediaPrompt || demo.prompt,
    notes: demo.notes,
    summary: usesReviewedMedia ? null : demo.summary,
    modeLabel: usesReviewedMedia
      ? mediaMode && mediaModeLabels[mediaMode] || ui.videoGeneration
      : presentation.modeLabel,
    outputLabel: presentation.outputLabel,
    durationLabel: usesReviewedMedia
      ? formatMediaDuration(input.demoMedia, input.locale)
      : presentation.duration ?? formatMediaDuration(input.demoMedia, input.locale),
    aspectLabel: usesReviewedMedia
      ? resolveMediaAspect(input.demoMedia)
      : presentation.aspectRatio ?? resolveMediaAspect(input.demoMedia),
    audioChipLabel: usesReviewedMedia
      ? input.demoMedia?.hasAudio ? ui.audioOn : ui.audioOff
      : resolveAudioChipLabel(input, presentation, ui),
    alt: usesReviewedMedia && mediaLabel
      ? `${title} ${ui.example.toLocaleLowerCase(input.locale)}`
      : presentation.altContext,
    posterSrc: input.demoMedia?.posterUrl ?? null,
    videoSrc: input.demoMedia?.videoUrl ?? input.demoMedia?.previewVideoUrl ?? null,
    fullHref: input.demoMedia?.href ?? null,
    illustration: demo.illustration && !usesReviewedMedia
      ? { ...getCinematicIllustration(input.modelSlug, demo.illustration.id), alt: demo.illustration.alt,
        credit: demo.illustration.credit }
      : undefined,
  };
}

function buildVideoPromptTabs(input: BuildModelPromptingViewModelInput): PromptingTab[] {
  const { cinematic, content, appGenerationEnabled } = input;
  if (!cinematic || cinematic.content.variant !== 'video' || cinematic.content.modelSlug !== content.modelSlug) return [];
  return (content.videoTabs ?? []).flatMap(({ proof, ...tab }) => {
    const asset = proof.kind === 'asset' ? cinematic.assets.find(item => item.id === proof.id && item.engineId === content.modelSlug) : undefined;
    const demo = proof.kind === 'capability' ? cinematic.capabilities?.items.find(item => item.id === proof.id)?.demonstration : undefined;
    const video = asset?.video ?? demo?.result;
    const copy = asset?.prompt || demo?.prompt;
    if (!video || !copy) return [];
    return [{
      ...tab, copy, video: { src: video.src, poster: video.poster, audio: video.audio },
      exampleLinks: {
        exampleHref: asset?.watchHref ?? null,
        usePromptHref: appGenerationEnabled ? asset?.videoCreation?.href ?? null : null,
      },
    }];
  });
}

export function buildModelPromptingViewModel(
  input: BuildModelPromptingViewModelInput,
): ModelPromptingViewModel {
  const ui = getModelPromptingUiCopy(input.locale);
  const workspaceBase = input.isImageEngine ? '/app/image' : '/app';
  const usePromptHref = input.appGenerationEnabled
    ? `${workspaceBase}?engine=${encodeURIComponent(input.engineId)}`
    : null;
  // Keep the illustrated recipe intact when the matching film isn't available.
  const film = input.cinematic?.promptFilm;
  const review = input.content.reviewedFilm;
  const promptFilm = film?.video && review && input.isVideoEngine
    && film.engineId === input.modelSlug && input.content.modelSlug === input.modelSlug
    && input.cinematic?.content.modelSlug === input.modelSlug && film.prompt === review.prompt
    ? {
        ...film, title: review.title, metadataLabel: review.metadataLabel,
        chapters: film.chapters?.map((chapter, i) => ({ ...chapter, caption: review.recipe.factors[i]?.title })),
      }
    : undefined;

  return {
    id: input.imageAnchorId,
    section: input.content.section,
    recipe: promptFilm ? review?.recipe : input.content.recipe,
    promptFilm,
    tabs: {
      items: [...input.content.tabs.map(tab => {
        if (!tab.matchPublicExample) {
          // The original prompt translations also belong to an approved shot list.
          // Localize phone references only for display. Keep exact gallery matches untouched.
          if (input.locale !== 'es' || tab.language !== 'es') return tab;
          const copy = tab.copy
            .replace(/\b(el|un) móvil\b/g, '$1 celular')
            .replace(/\b([Ll]os|[Cc]uatro) móviles\b/g, '$1 celulares');
          return copy === tab.copy ? tab : { ...tab, copy };
        }
        // Only the selected public gallery can establish a rendered recipe.
        // Its replay link restores settings and reference images from that job.
        const example = input.galleryVideos?.find(media =>
          media.id && media.videoUrl && media.promptFull === tab.copy);
        return { ...tab, exampleLinks: {
          exampleHref: example?.href ?? null,
          usePromptHref: input.appGenerationEnabled ? example?.recreateHref ?? null : null,
        } };
      }), ...buildVideoPromptTabs(input)],
      notesById: Object.fromEntries(
        input.content.tabNotes.map((note) => [note.tabId, note.body]),
      ),
      exampleHref: input.demoMedia?.href ?? null,
      usePromptHref,
    },
    globalPrinciples: input.content.globalPrinciples,
    engineWhy: input.content.engineWhy,
    referenceWorkflows: input.referenceWorkflows,
    defaultPresentation: {
      locale: input.locale,
      mode: input.isVideoEngine ? 'video' : 'image',
      supportsAudio: input.supportsNativeAudio,
      demo: input.content.demo && input.demoMedia
        ? {
            media: input.demoMedia,
            label: input.content.demo.title,
            audioBadgeLabel: input.defaultDemoPresentation.audioBadgeLabel,
            altContext: input.defaultDemoPresentation.altContext,
            promptLabel: input.defaultDemoPromptSource === 'media'
              ? undefined
              : input.content.demo.promptLabel,
            promptLines: input.defaultDemoPromptSource === 'media'
              ? []
              : input.content.demo.prompt.split('\n'),
          }
        : null,
    },
    demo: input.content.demo
      ? buildDemoViewModel(input, input.content.demo, ui)
      : null,
    imageExamples: input.content.imageExamples
      ? { ...input.content.imageExamples, workspaceHref: usePromptHref }
      : null,
    ui,
  };
}
