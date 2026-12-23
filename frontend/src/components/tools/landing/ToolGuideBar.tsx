import React from 'react';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import { localizePathFromEnglish } from '@/lib/i18n/paths';
import { ToolGuideMenu } from './ToolGuideMenu';

type Props = {
  locale: AppLocale;
  active: string;
  current: string;
  all: string;
  open?: string;
};

export function ToolGuideBar({ locale, active, current, all, open }: Props) {
  return (
    <div className="tool-guide-bar">
      <nav aria-label={all}>
        <a href={localizePathFromEnglish(locale, '/tools')}><ArrowLeft size={15} aria-hidden />{all}</a>
        <span aria-hidden>/</span>
        <span aria-current="page">{current}</span>
      </nav>
      <div>
        <ToolGuideMenu locale={locale} active={active} />
        {open && <a className="tool-journey-open" href={`/app/tools/${active}?lang=${locale}`}>{open}<ArrowUpRight size={15} aria-hidden /></a>}
      </div>
    </div>
  );
}
