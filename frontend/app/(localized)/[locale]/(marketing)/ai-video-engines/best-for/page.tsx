import { publicPageDate } from '@/lib/seo/public-dates';
import type { Metadata } from 'next';
import { GuideDirectory } from './_components/GuideDirectory';
import type { AppLocale } from '@/i18n/locales';
import { buildSeoMetadata } from '@/lib/seo/metadata';
import { getLocalizedUrl } from '@/lib/metadataUrls';
import { getContentEntries } from '@/lib/content/markdown';
import { BEST_FOR_PAGES, type BestForEntry } from './[usecase]/_lib/best-for-detail-config';

type HubBestForEntry = BestForEntry & {
  displayTitle: string;
  displayDescription?: string;
};

const HUB_COPY: Record<
  AppLocale,
  {
    title: string;
    description: string;
    empty: string;
    featured: string;
    viewModels: string;
    chooseCta: string;
  }
> = {
  en: {
    title: 'Best AI Video Engines by Use Case, Price & Quality',
    description: 'Choose the right AI video engine for cinematic shots, ads, image-to-video, 4K delivery, fast drafts, product videos and creator-style content.',
    empty: 'More guides are on the way.',
    featured: 'Featured models',
    viewModels: 'View all models',
    chooseCta: 'Compare engines',
  },
  fr: {
    title: 'Meilleurs modèles vidéo IA par usage',
    description: 'Comparez les modèles vidéo IA selon votre projet, du premier essai à la livraison en 4K, avec des exemples et des conseils par usage.',
    empty: 'D’autres guides arrivent bientôt.',
    featured: 'Modèles mis en avant',
    viewModels: 'Voir tous les modèles',
    chooseCta: 'Comparer les modèles',
  },
  es: {
    title: 'Los mejores modelos de video con IA para cada proyecto',
    description: 'Compara modelos de video con IA para animar fotos, crear anuncios, dirigir varias tomas o entregar en 4K. Revisa ejemplos y límites por proyecto.',
    empty: 'Pronto habrá más guías.',
    featured: 'Modelos destacados',
    viewModels: 'Ver todos los modelos',
    chooseCta: 'Comparar modelos',
  },
};

export async function generateMetadata(props: { params: Promise<{ locale: AppLocale }> }): Promise<Metadata> {
  const params = await props.params;
  const locale = params.locale ?? 'en';
  const copy = HUB_COPY[locale] ?? HUB_COPY.en;
  return buildSeoMetadata({
    locale,
    title: copy.title,
    description: copy.description,
    englishPath: '/ai-video-engines/best-for',
    robots: BEST_FOR_PAGES.length ? undefined : { index: false, follow: true },
    titleBranding: 'none',
    keywords: locale === 'fr'
      ? [copy.title, 'générateur vidéo IA', 'image en vidéo', 'vidéo IA 4K', 'vidéo publicitaire IA']
      : locale === 'es'
        ? [copy.title, 'generador de video con IA', 'imagen a video', 'video con IA en 4K', 'anuncios UGC']
        : [copy.title, 'best AI video generator', 'AI video engines by use case', 'cinematic AI video generator',
          'image-to-video AI generator', '4K AI video generator', 'UGC AI video generator'],
  });
}

export default async function BestForHubPage(props: { params: Promise<{ locale: AppLocale }> }) {
  const params = await props.params;
  const locale = params.locale ?? 'en';
  const copy = HUB_COPY[locale] ?? HUB_COPY.en;
  const guides = await resolveHubGuides(locale);
  const itemListJsonLd = buildHubItemListJsonLd(locale, guides, copy.title);
  const webPageJsonLd = buildHubWebPageJsonLd(locale, copy);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(itemListJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(webPageJsonLd) }} />

      <GuideDirectory locale={locale} guides={guides} copy={copy} />
    </>
  );
}

async function resolveHubGuides(locale: AppLocale): Promise<HubBestForEntry[]> {
  const localizedRoot = locale === 'en' ? 'content/en/best-for' : `content/${locale}/best-for`;
  const [localizedEntries, englishEntries] = await Promise.all([
    getContentEntries(localizedRoot),
    locale === 'en' ? Promise.resolve([]) : getContentEntries('content/en/best-for'),
  ]);
  const localizedBySlug = new Map(localizedEntries.map((entry) => [entry.slug, entry]));
  const englishBySlug = new Map(englishEntries.map((entry) => [entry.slug, entry]));

  return BEST_FOR_PAGES.map((entry) => {
    const content = localizedBySlug.get(entry.slug) ?? englishBySlug.get(entry.slug);
    return {
      ...entry,
      displayTitle: content?.title ?? entry.title,
      displayDescription: content?.description ?? entry.description,
    };
  });
}

function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

function buildHubItemListJsonLd(locale: AppLocale, guides: HubBestForEntry[], title: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: title,
    itemListOrder: 'https://schema.org/ItemListOrderAscending',
    itemListElement: guides.map((entry, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: entry.displayTitle,
      url: getLocalizedUrl(locale, `/ai-video-engines/best-for/${entry.slug}`),
    })),
  };
}

function buildHubWebPageJsonLd(locale: AppLocale, copy: (typeof HUB_COPY)[AppLocale]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    dateModified: publicPageDate('/ai-video-engines/best-for', locale),
    name: copy.title,
    description: copy.description,
    url: getLocalizedUrl(locale, '/ai-video-engines/best-for'),
  };
}
