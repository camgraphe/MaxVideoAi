import type { AppLocale } from '@/i18n/locales';
import type { CreatorToolId } from '@/lib/toolbox/creator-availability';
import { buildSeoMetadata } from '@/lib/seo/metadata';
import { getCreatorDetailCopy } from './creator-detail-copy';
import { getCreatorGuideCopy } from './creator-guide-intros';

export function buildCreatorToolMetadata(id: CreatorToolId, locale: AppLocale) {
  const illustrated = process.env.MAXVIDEOAI_PUBLIC_PAGES === 'v3';
  const content = getCreatorGuideCopy(locale, id, illustrated);
  return buildSeoMetadata({
    locale,
    title: content.searchTitle,
    description: content.description,
    englishPath: `/tools/${id}`,
    availableLocales: ['en', 'fr', 'es'],
    ...(illustrated || id === 'video-focus-fix' ? {
      image: `/assets/tools/creator-art/${id}-1536.webp`,
      imageDimensions: { width: 1536, height: 1024 },
      imageAlt: illustrated ? getCreatorDetailCopy(locale).tools[id].artAlt : content.name,
    } : {}),
  });
}
