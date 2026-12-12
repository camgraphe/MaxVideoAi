import config from '@/config/social-preview-images.json';
import type { AppLocale } from '@/i18n/locales';

export const BRAND_SOCIAL_IMAGE = `${config.directory}/brand.jpg`;

export const socialPreviewPages = [
  'home', 'models', 'models-image', 'models-video', 'compare',
  'pricing', 'payg', 'mcp', 'chatgpt', 'upscale',
] as const;

export function pageSocialImage(page: typeof socialPreviewPages[number], locale: AppLocale): string {
  return `${config.directory}/${locale}/${page}.jpg`;
}

const cinemaHomeAlt: Record<AppLocale, string> = {
  en: 'MaxVideoAI. AI video, pay as you go. An orange robot fish chases a light across the water.',
  fr: 'MaxVideoAI. La vidéo IA sans abonnement. Un poisson robot orange poursuit une lumière sur l’eau.',
  es: 'MaxVideoAI. Video con IA sin suscripción. Un pez robot de color naranja persigue una luz sobre el agua.',
};

export function homeSocialPreview(locale: AppLocale, cinema: boolean, title: string) {
  if (!cinema) return { image: pageSocialImage('home', locale), imageAlt: title };
  return {
    image: `${config.cinemaHomeDirectory}/${locale}/home.jpg`,
    imageAlt: cinemaHomeAlt[locale],
  };
}

const modelCards = new Set(config.modelCards);
const archiveCards = new Set(config.archiveCards);

export function modelSocialImage(slug: string, locale: AppLocale): string | undefined {
  if (modelCards.has(slug)) return `${config.directory}/models/${slug}.jpg`;
  if (archiveCards.has(slug)) return `${config.directory}/${locale}/archives/${slug}.jpg`;
  return undefined;
}
