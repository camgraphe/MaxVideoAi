import Link from 'next/link';
import type { AppLocale } from '@/i18n/locales';
import { academyCopy } from '@/lib/academy/copy';
import { storyboardStudyLink } from '@/lib/storyboard-examples';
import { academyStudyLink } from '@/lib/academy/entry-links';

export function VideoWatchGuides({ locale, path }: { locale: AppLocale; path: string }) {
  const study = academyStudyLink(locale, path);
  const storyboard = storyboardStudyLink(locale, path);
  if (!study && !storyboard) return null;
  return <>
    {storyboard && <p className="mt-5 px-5 text-sm leading-6 sm:px-0" data-storyboard-guide>
      <Link href={storyboard.href} prefetch={false} className="font-medium underline underline-offset-4 hover:text-brand">
        {storyboard.label}
      </Link>
    </p>}
    {study && <p className="mt-5 px-5 text-sm leading-6 sm:px-0" data-academy-guides="film">
      <span className="text-text-secondary">{academyCopy[locale].guide} · </span>
      <Link href={study.href} prefetch={false} className="font-medium underline underline-offset-4 hover:text-brand">{study.title}</Link>
    </p>}
  </>;
}
