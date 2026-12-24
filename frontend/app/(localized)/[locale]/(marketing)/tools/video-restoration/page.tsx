import type { Metadata } from 'next';
import type { AppLocale } from '@/i18n/locales';
import { buildSeoMetadata } from '@/lib/seo/metadata';
import { restorationGuide } from '@/components/tools/video-restoration/restoration-guide';
import { VideoRestorationPage } from '@/components/tools/video-restoration/VideoRestorationPage';

type Props = { params: Promise<{ locale: AppLocale }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const { title, description, actions } = restorationGuide(locale);
  return buildSeoMetadata({
    locale, title, description, englishPath: '/tools/video-restoration', availableLocales: ['en', 'fr', 'es'],
    image: actions[0].src, imageDimensions: { width: 1200, height: 676 },
    imageAlt: actions[0].alt, titleBranding: 'none',
  });
}

export default async function RestorationPage({ params }: Props) {
  return <VideoRestorationPage locale={(await params).locale} />;
}
