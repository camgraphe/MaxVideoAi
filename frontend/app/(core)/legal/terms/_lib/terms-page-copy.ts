import type { AppLocale } from '@/i18n/locales';

export const METADATA_COPY: Record<AppLocale, { title: string; description: string; imageAlt: string }> = {
  en: {
    title: 'Terms of Service',
    description: 'MaxVideoAI Terms of Service governing access to the platform and AI-assisted video generation tools.',
    imageAlt: 'Terms of Service document.',
  },
  fr: {
    title: "Conditions d’utilisation",
    description:
      'Conditions d’utilisation de MaxVideoAI encadrant l’accès à la plateforme et aux outils de génération vidéo assistée par IA.',
    imageAlt: "Document des Conditions d’utilisation.",
  },
  es: {
    title: 'Términos del servicio',
    description:
      'Términos del servicio de MaxVideoAI que regulan el acceso a la plataforma y a las herramientas de generación de video asistida por IA.',
    imageAlt: 'Documento de Términos del servicio.',
  },
};

export const HEADER_COPY: Record<AppLocale, { title: string; companyLine: string; mentionsLabel: string; contactLabel: string }> = {
  en: {
    title: 'Terms of Service',
    companyLine: 'Provider and seller for new purchases on MaxVideoAI',
    mentionsLabel: 'Legal notice',
    contactLabel: 'Contact:',
  },
  fr: {
    title: "Conditions d’utilisation",
    companyLine: "Prestataire et vendeur pour les nouveaux achats sur MaxVideoAI",
    mentionsLabel: 'Mentions légales',
    contactLabel: 'Contact :',
  },
  es: {
    title: 'Términos del servicio',
    companyLine: 'Prestador y vendedor de las nuevas compras en MaxVideoAI',
    mentionsLabel: 'Aviso legal',
    contactLabel: 'Contacto:',
  },
};
