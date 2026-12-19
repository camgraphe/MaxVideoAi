import Image from 'next/image';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/locales';
import { clock } from '@/lib/academy/copy';
import type { LessonCard } from '../_lib/cards';

export function Card({ item, locale }: { item: LessonCard; locale: AppLocale }) {
  return (
    <Link href={{ pathname: '/academy/[slug]', params: { slug: item.slug } }}
      prefetch={false} currentLocale={locale} className="academy-card">
      <span className="academy-still">
        <Image src={item.poster} alt="" aria-hidden="true" width={1280} height={720} sizes="(max-width: 760px) 46vw, (max-width: 1000px) 31vw, 310px" />
        {item.duration ? <span className="academy-duration">{clock(Math.round(item.duration))}</span> : null}
      </span>
      <span className="academy-card-label"><span>{item.id}.</span> {item.title}</span>
    </Link>
  );
}
