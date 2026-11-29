import type { AppLocale } from '@/i18n/locales';

export const firstVideoRequest = {
  en: 'I’d like a Reel to introduce what I do.',
  fr: 'J’aimerais un Reel pour présenter mon activité.',
  es: 'Me gustaría crear un reel para presentar lo que hago.',
} satisfies Record<AppLocale, string>;

export const chatGptReelExample = {
  en: 'In a test chat about a pottery studio, ChatGPT suggested opening on the potter’s hands at the wheel, then showing the blue bowls and inviting viewers to Saturday’s class.',
  fr: 'Dans un essai sur un atelier de céramique, ChatGPT a proposé de filmer les mains sur le tour, puis les bols en grès bleu, avant d’inviter le public à l’initiation du samedi.',
  es: 'En una prueba sobre un taller de cerámica, ChatGPT propuso abrir con las manos en el torno, mostrar los cuencos azules e invitar al público a la clase del sábado.',
} satisfies Record<AppLocale, string>;
