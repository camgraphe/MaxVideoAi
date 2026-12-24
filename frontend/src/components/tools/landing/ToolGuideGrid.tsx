import React from 'react';
import type { AppLocale } from '@/i18n/locales';
import { guideHref } from './tools-collection';
import { ToolDirectoryGrid } from '../ToolDirectoryGrid';
import { toolDirectory, type DirectorySection } from '../tool-directory';

export function ToolGuideGrid({ locale, section }: { locale: AppLocale; section: DirectorySection }) {
  const items = toolDirectory(locale).filter(tool => tool.section === section);
  return <ToolDirectoryGrid section={section} items={items} publicHref={tool => guideHref(locale, tool)} />;
}
