import { BRAND_SOCIAL_IMAGE } from '@/lib/seo/social-preview-images';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { localePathnames, locales, type AppLocale } from '@/i18n/locales';
import { buildSlugMap } from '@/lib/i18nSlugs';
import { SITE_BASE_URL } from '@/lib/metadataUrls';
import { buildSeoMetadata } from '@/lib/seo/metadata';
import { resolveExampleCanonicalSlug } from '@/lib/examples-links';
import { getExampleModelLanding } from '@/lib/examples/modelLanding';
import { getExampleFamilyPageConfig, getMarketingExampleRouteSlugs } from '@/lib/model-families';
import { selectFamilyMetadataVideo } from './_lib/family-metadata-video';
import ExamplesPage from '../page';
import { readFirstFamilyGalleryPage } from '../_lib/first-family-gallery-page';
import { getExamplesPaginationSeo, withExamplesPaginationMetadata } from '../_lib/examples-pagination-seo';

const SITE = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') || SITE_BASE_URL;
const EXAMPLE_MODEL_SLUG_SET = new Set(getMarketingExampleRouteSlugs().map((slug) => slug.toLowerCase()));
const UNBRANDED_EXAMPLE_MODEL_TITLE_SLUGS = new Set(['kling']);
const GALLERY_SLUG_MAP = buildSlugMap('gallery');

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';
export const revalidate = 60;
export const dynamicParams = false;

export function generateStaticParams() {
  return locales.flatMap((locale) => getMarketingExampleRouteSlugs().map((model) => ({ locale, model })));
}

function normalizeExampleSlug(value: string): string {
  return value.trim().toLowerCase();
}

function toAbsoluteUrl(url?: string | null): string | null {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  if (url.startsWith('//')) return `https:${url}`;
  if (url.startsWith('/')) return `${SITE}${url}`;
  return `${SITE}/${url}`;
}

function buildExamplesHref(
  locale: AppLocale,
  slug: string,
  searchParams?: Record<string, string | string[] | undefined>
): string {
  const prefix = localePathnames[locale] ? `/${localePathnames[locale]}` : '';
  const segment = GALLERY_SLUG_MAP[locale] ?? GALLERY_SLUG_MAP.en ?? 'examples';
  const basePath = `${prefix}/${segment}/${slug}`.replace(/\/{2,}/g, '/');
  if (!searchParams) return basePath;
  const params = new URLSearchParams();
  Object.entries(searchParams).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      value.forEach((entry) => {
        if (typeof entry === 'string' && entry.length) params.append(key, entry);
      });
      return;
    }
    if (typeof value === 'string' && value.length) {
      params.set(key, value);
    }
  });
  const suffix = params.toString();
  return suffix ? `${basePath}?${suffix}` : basePath;
}

export async function generateMetadata(
  props: {
    params: Promise<{ locale: AppLocale; model: string }>;
    searchParams?: Promise<Record<string, string | string[] | undefined>>;
  }
): Promise<Metadata> {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const normalized = normalizeExampleSlug(params.model);
  if (!EXAMPLE_MODEL_SLUG_SET.has(normalized)) {
    notFound();
  }
  const canonical = resolveExampleCanonicalSlug(normalized) ?? normalized;
  const modelLanding = getExampleModelLanding(params.locale, canonical);
  const modelLabel = modelLanding?.label ?? canonical.replace(/-/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
  const title = modelLanding?.metaTitle ?? `${modelLabel} AI Video Examples | MaxVideoAI`;
  const description =
    modelLanding?.metaDescription ??
    `Explore ${modelLabel} examples with prompts and settings, then open a video detail page to see its current model price on MaxVideoAI.`;
  const paginationSeo = getExamplesPaginationSeo(searchParams ?? {});
  const usesFirstGalleryPage = canonical === normalized && searchParams?.page === undefined && paginationSeo.index;
  const heroVideo = await selectFamilyMetadataVideo(canonical, usesFirstGalleryPage ? readFirstFamilyGalleryPage : undefined);
  const ogImage = toAbsoluteUrl(heroVideo?.thumbUrl)
    ?? toAbsoluteUrl(modelLanding?.cover?.src)
    ?? `${SITE}${BRAND_SOCIAL_IMAGE}`;
  const familyPageConfig = getExampleFamilyPageConfig(canonical);
  const noindex = !paginationSeo.index || familyPageConfig?.stage === 'public_noindex';

  const metadata = buildSeoMetadata({
    locale: params.locale,
    title,
    description,
    englishPath: `/examples/${canonical}`,
    image: ogImage,
    imageAlt: !heroVideo && modelLanding?.cover ? modelLanding.cover.alt : 'MaxVideo AI — Examples gallery preview',
    titleBranding: params.locale === 'en' && UNBRANDED_EXAMPLE_MODEL_TITLE_SLUGS.has(canonical) ? 'none' : 'auto',
    robots: {
      index: !noindex,
      follow: true,
    },
  });
  return withExamplesPaginationMetadata(metadata, params.locale, `/examples/${canonical}`, paginationSeo.canonicalPage);
}

export default async function ExamplesModelPage(
  props: {
    params: Promise<{ locale: AppLocale; model: string }>;
    searchParams?: Promise<Record<string, string | string[] | undefined>>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const normalized = normalizeExampleSlug(params.model);
  if (!EXAMPLE_MODEL_SLUG_SET.has(normalized)) {
    notFound();
  }
  const canonical = resolveExampleCanonicalSlug(normalized);
  if (!canonical) {
    notFound();
  }
  if (canonical !== normalized) {
    permanentRedirect(buildExamplesHref(params.locale, canonical, searchParams));
  }

  const mergedSearchParams = {
    ...(searchParams ?? {}),
    engine: normalized,
    __engineFromPath: normalized,
  };
  return <ExamplesPage params={Promise.resolve({ locale: params.locale })} searchParams={Promise.resolve(mergedSearchParams)} />;
}
