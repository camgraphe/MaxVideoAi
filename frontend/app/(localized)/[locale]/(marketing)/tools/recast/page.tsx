import type { Metadata } from 'next';
import type { AppLocale } from '@/i18n/locales';
import { buildSeoMetadata } from '@/lib/seo/metadata';
import { recastGuide } from '@/components/tools/character-builder/landing/recast/recast-guide';
import { RECAST_ILLUSTRATION, RecastLandingPage } from '@/components/tools/character-builder/landing/recast/RecastLandingPage';

type Props = { params: Promise<{ locale: AppLocale }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const { title, description, alt } = recastGuide(locale);
  return buildSeoMetadata({
    locale, title, description, englishPath: '/tools/recast', availableLocales: ['en', 'fr', 'es'],
    image: RECAST_ILLUSTRATION, imageDimensions: { width: 1280, height: 721 }, imageAlt: alt,
  });
}

export default async function RecastPage({ params }: Props) {
  return <RecastLandingPage locale={(await params).locale} />;
}
