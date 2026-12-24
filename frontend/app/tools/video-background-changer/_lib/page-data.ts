import type { AppLocale } from '@/i18n/locales';
import { buildToolBreadcrumbJsonLd, buildToolHowToJsonLd } from '@/components/tools/landing/tool-marketing-json-ld';
import { CANONICAL_PRODUCTION_ORIGIN } from '@/lib/siteOrigin';
import { buildSeoMetadata } from '@/lib/seo/metadata';
import { PUBLISHED_VIDEO_BACKGROUND_MEDIA } from './media';

export const VIDEO_BACKGROUND_PATH = '/tools/video-background-changer';
export const VIDEO_BACKGROUND_CTA = '/app?engine=wan-3-prime&mode=v2v';

export function buildVideoBackgroundMetadata() {
  return buildSeoMetadata({
    locale: 'en',
    englishPath: VIDEO_BACKGROUND_PATH,
    availableLocales: ['en'],
    title: 'AI Video Background Changer | MaxVideoAI',
    description: 'Change the setting of an existing video with AI. Compare an original clip and its Wan 3 Prime edit, understand the limits, then review your own quote.',
  });
}

export function getPublishedVideoBackgroundMedia() {
  return PUBLISHED_VIDEO_BACKGROUND_MEDIA;
}

export function getVideoBackgroundGuide(locale: AppLocale) {
  return locale === 'en' && getPublishedVideoBackgroundMedia()
    ? { href: VIDEO_BACKGROUND_PATH, label: 'See how Wan 3 Prime changes a video background' }
    : null;
}

export const sceneChangeSteps = [
  {
    title: 'Choose your moment',
    body: 'Open Modify Video in Wan 3 Prime. Upload a clip or choose one from Media, then keep the whole action inside your excerpt.',
  },
  {
    title: 'Describe the new place',
    body: 'Describe the setting and the light. Name the details you want to keep, such as a jacket, a camera angle or the timing of a gesture.',
  },
  {
    title: 'Review, then decide',
    body: 'Check the current quote before starting. Compare the finished clip with the original, listen if audio is on, and download the version you want.',
  },
];

export const sceneChangeName = 'How to change the background of an existing video';
export const sceneChangeIntro = 'Use one complete action, such as a gesture or a spoken sentence, to see how the new setting affects the subject in motion.';

export function buildSceneChangeSchemas() {
  const canonicalUrl = CANONICAL_PRODUCTION_ORIGIN + VIDEO_BACKGROUND_PATH;
  return [
    buildToolBreadcrumbJsonLd({
      canonicalUrl,
      breadcrumb: { home: 'Home', tools: 'Tools', current: 'AI video background changer' },
    }),
    buildToolHowToJsonLd({
      canonicalUrl,
      name: sceneChangeName,
      description: sceneChangeIntro,
      steps: sceneChangeSteps,
    }),
  ];
}
