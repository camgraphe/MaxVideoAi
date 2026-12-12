import { SITE_ORIGIN } from '@/lib/siteOrigin';
import type { AppLocale } from '@/i18n/locales';
import type { FaqItem, ProviderItem } from '@/components/marketing/home/HomeRedesignSections';
import type { RedesignContent } from './home-route-data';
import { buildSiteOrganizationReference } from '@/lib/seo/site-organization-schema';

const SOFTWARE_FEATURES: Record<AppLocale, string[]> = {
  en: [
    'Pay-as-you-go multi-engine AI video generation workspace',
    'Compare AI video models before generating',
    'Live price before you generate',
    'Text-to-video, image-to-video, video-to-video and reference workflows',
    'Automatic credit refunds on technically failed generation jobs',
  ],
  fr: [
    'Création de vidéos IA avec plusieurs modèles et paiement à l’usage',
    'Comparaison des modèles vidéo IA avant de générer',
    'Prix exact affiché avant de générer',
    'Génération à partir de texte, d’images, de vidéos et de références',
    'Remboursement automatique des crédits en cas d’échec technique',
  ],
  es: [
    'Varios modelos de video con IA y pago por uso',
    'Comparación de modelos de video con IA antes de generar',
    'Precio exacto antes de generar',
    'Creación de videos a partir de texto, imágenes, clips y referencias',
    'Devolución automática de créditos si la generación falla por un problema técnico',
  ],
};

export function buildSoftwareSchema(
  content: RedesignContent,
  locale: AppLocale = 'en',
  description = content.hero.subtitle,
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'MaxVideoAI',
    applicationCategory: 'VideoEditorApplication',
    operatingSystem: 'Web',
    url: `https://maxvideoai.com${locale === 'en' ? '' : `/${locale}`}`,
    inLanguage: locale,
    description,
    provider: buildSiteOrganizationReference(),
    featureList: SOFTWARE_FEATURES[locale],
  };
}

export function buildFaqSchema(items: FaqItem[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };
}

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function buildItemListSchema(content: RedesignContent, providers: ProviderItem[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: content.providers.title,
    itemListElement: providers.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.model.toLowerCase().startsWith(item.provider.toLowerCase())
        ? item.model
        : `${item.provider} ${item.model}`,
    })),
  };
}

export function buildModelListSchema(orbit: {
  label: string;
  items: ReadonlyArray<{ name: string; publicHref: string | null }>;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: orbit.label,
    itemListOrder: 'https://schema.org/ItemListUnordered',
    itemListElement: orbit.items.map(({ name, publicHref }, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name,
      ...(publicHref ? { url: SITE_ORIGIN + publicHref } : {}),
    })),
  };
}
