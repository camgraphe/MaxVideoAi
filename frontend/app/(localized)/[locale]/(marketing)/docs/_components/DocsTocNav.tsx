import type { ReactNode } from 'react';
import { academyLessons } from '@/lib/academy/catalog';
import type { AppLocale } from '@/i18n/locales';
import { LessonNavigator } from '../../academy/_components/LessonNavigator.client';
import { lessonCard } from '../../academy/_lib/cards';
import DocsTocActive from '../components/DocsTocActive';
import '../../academy/academy.css';
import '../../academy/reader.css';
import '../../academy/navigation.css';
import '../../academy/directory.css';

type Props = { children: ReactNode; locale: AppLocale; article?: 'start' | 'safety' };

export function DocsTocNav({ children, locale, article }: Props) {
  const items = academyLessons(locale).map(lessonCard);
  return (
    <div className="container-page academy reader-page">
      <div className="guide-directory">
        <LessonNavigator locale={locale} items={items} reference={article ?? 'index'} />
        <div className="guide-body docs-body">
          {!article && <DocsTocActive />}
          {children}
        </div>
      </div>
    </div>
  );
}
