import React from 'react';
import type { AppLocale } from '@/i18n/locales';
import { getReleasedCreatorToolIds } from '@/lib/toolbox/creator-availability';
import { ToolGuideGrid } from '../landing/ToolGuideGrid';
import { directoryCopy } from '../tool-directory';

export function CreatorToolsCollection({ locale }: { locale: AppLocale }) {
  if (!getReleasedCreatorToolIds().some(id => id !== 'video-focus-fix')) return null;
  return <section className="tools-hub-collection" id="editing"><div className="container-page">
    <header><h2>{directoryCopy(locale).editing}</h2></header>
    <ToolGuideGrid locale={locale} section="editing" />
  </div></section>;
}
