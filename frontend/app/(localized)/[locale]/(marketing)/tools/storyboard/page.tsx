import type { Metadata } from 'next';
import type { AppLocale } from '@/i18n/locales';
import { buildSeoMetadata } from '@/lib/seo/metadata';
import { storyboardExample } from '@/lib/storyboard-example';
import { storyboardGuide } from '@/components/tools/storyboard/landing/storyboard-guide';
import { StoryboardLandingPage } from '@/components/tools/storyboard/landing/StoryboardLandingPage';

type Props = { params: Promise<{ locale: AppLocale }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const { title, description } = storyboardGuide(locale);
  const scene = storyboardExample(locale);
  return buildSeoMetadata({
    locale, title, description, englishPath: '/tools/storyboard', availableLocales: ['en', 'fr', 'es'],
    image: scene.shots[0].src, imageDimensions: { width: 1440, height: 811 },
    imageAlt: scene.subject, titleBranding: 'none',
  });
}

export default async function StoryboardPage({ params }: Props) {
  return <StoryboardLandingPage locale={(await params).locale} />;
}
