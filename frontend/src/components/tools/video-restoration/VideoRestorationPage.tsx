import { ToolDecision } from '@/components/tools/landing/ToolDecision';
import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import { localizePathFromEnglish } from '@/lib/i18n/paths';
import { isCreatorToolPublic } from '@/lib/toolbox/creator-availability';
import { ToolGuideBar } from '../landing/ToolGuideBar';
import { buildToolBreadcrumbJsonLd, serializeJsonLd } from '../landing/tool-marketing-json-ld';
import { restorationGuide } from './restoration-guide';
import { RestorationChoice } from './RestorationChoice.client';
import styles from './restoration.module.css';

export function VideoRestorationPage({ locale }: { locale: AppLocale }) {
  const c = restorationGuide(locale);
  const canonicalUrl = 'https://maxvideoai.com' + localizePathFromEnglish(locale, '/tools/video-restoration');
  const schema = [
    buildToolBreadcrumbJsonLd({ locale, canonicalUrl, breadcrumb: { home: c.home, tools: c.tools, current: c.name } }),
    {
      '@context': 'https://schema.org', '@type': 'ItemList', name: c.name, description: c.description,
      url: canonicalUrl, numberOfItems: c.actions.length,
      itemListElement: c.actions.map((action, i) => ({
        '@type': 'ListItem', position: i + 1, name: action.title, url: canonicalUrl + '#' + action.id,
      })),
    },
  ];
  return <div className={`container-page ${styles.page}`}>
    {schema.map(item => <script type="application/ld+json" key={item['@type']} dangerouslySetInnerHTML={{ __html: serializeJsonLd(item) }} />)}
    {c.actions.map(action => <span className={styles.anchor} id={action.id} key={action.id} aria-hidden />)}
    <ToolGuideBar locale={locale} active="video-restoration" current={c.name} all={c.tools} />
    <RestorationChoice headline={c.headline} intro={c.intro} open={c.open} art={c.art} actions={c.actions} />
    <section className={styles.limits}>
      <h2>{c.settings}</h2><p>{c.limits}</p>
      <ul>{c.actions.map(action => <li key={action.id}>
        <Link prefetch={false} href={action.href} data-analytics-event="tool_cta_click"
          data-analytics-tool-name={action.id} data-analytics-tool-surface="public" data-analytics-cta-location="guide">
          <div className={styles.thumb}><Image fill sizes="(max-width: 760px) 84px, (max-width: 1400px) 24vw, 295px"
            loading="lazy" src={action.src} alt="" /></div>
          <div className={styles.label}><h3>{action.title}</h3><span>{action.options}</span></div>
          <p>{action.advice}</p><ArrowRight aria-hidden size={22} />
        </Link>
      </li>)}</ul>
    </section>
    <ToolDecision locale={locale} id="video-restoration" />
    <div className={styles.more}>
      {isCreatorToolPublic('video-focus-fix') && <Link prefetch={false} href={localizePathFromEnglish(locale, '/tools/video-focus-fix')}>
        {c.focus}<ArrowUpRight size={18} aria-hidden />
      </Link>}
      <Link prefetch={false} href={localizePathFromEnglish(locale, '/tools/upscale')}>{c.upscale}<ArrowUpRight size={18} aria-hidden /></Link>
    </div>
  </div>;
}
