import React from 'react';
import { ArrowUpRight, Plus } from 'lucide-react';
import Link from 'next/link';
import type { AppLocale } from '@/i18n/locales';
import { localizePathFromEnglish } from '@/lib/i18n/paths';
import { buildMarketingServiceJsonLd } from '@/lib/seo/marketingServiceJsonLd';
import { storyboardExample } from '@/lib/storyboard-example';
import { ToolGuideBar } from '../../landing/ToolGuideBar';
import { buildToolBreadcrumbJsonLd, buildToolHowToJsonLd, serializeJsonLd } from '../../landing/tool-marketing-json-ld';
import { isCreatorToolPublic } from '@/lib/toolbox/creator-availability';
import { directoryCopy } from '../../tool-directory';
import { storyboardGuide } from './storyboard-guide';
import { passengerExample } from './storyboard-passenger';
import { StoryboardStudy } from './StoryboardStudy';
import { StoryboardSequence } from './StoryboardSequence.client';
import styles from './storyboard-guide.module.css';

export function StoryboardLandingPage({ locale }: { locale: AppLocale }) {
  const c = storyboardGuide(locale);
  const scene = storyboardExample(locale);
  const canonicalUrl = 'https://maxvideoai.com' + localizePathFromEnglish(locale, '/tools/storyboard');
  const name = 'Storyboard Studio';
  const schema = [
    buildToolBreadcrumbJsonLd({ locale, canonicalUrl, breadcrumb: { home: c.home, tools: c.tools, current: name } }),
    buildMarketingServiceJsonLd({ name, description: c.intro, serviceType: c.service, url: canonicalUrl }),
    buildToolHowToJsonLd({ canonicalUrl, name: c.guide, description: c.intro, steps: c.steps }),
  ];
  return <div className={`container-page ${styles.page}`}>
    {schema.map(item => <script type="application/ld+json" key={item['@type']} dangerouslySetInnerHTML={{ __html: serializeJsonLd(item) }} />)}
    <ToolGuideBar locale={locale} active="storyboard" current={name} all={c.tools} />
    <section className={styles.intro}>
      <div className={styles.lead}>
        <h1>{name}</h1>
        <p>{c.intro}</p>
        <div className={styles.actions}>
          <Link href={`/app/tools/storyboard?lang=${locale}`} prefetch={false} data-analytics-event="tool_cta_click"
            data-analytics-tool-name="storyboard" data-analytics-tool-surface="public" data-analytics-cta-location="hero">
            {c.create}<ArrowUpRight size={18} aria-hidden />
          </Link>
          <Link href={`/app/tools/storyboard?example=high-tide&lang=${locale}`} prefetch={false} data-analytics-event="tool_cta_click"
            data-analytics-tool-name="storyboard" data-analytics-tool-surface="public" data-analytics-cta-location="example">
            {c.tryScene}
          </Link>
        </div>
      </div>
      <StoryboardSequence scene={scene}
        labels={{ ...c.player, nextBoard: passengerExample(locale).next, exampleLabel: c.art, frameNotice: c.art, outputTitle: scene.title, previous: c.previous, next: c.next, shots: c.shots }} />
    </section>
    <section className={styles.guide}>
      <h2>{c.guide}</h2>
      <ol>{c.steps.map((step, index) => <li id={`step-${index + 1}`} key={step.title}>
        <h3>{index + 1}. {step.title}</h3>
        <p>{step.body}</p>
      </li>)}</ol>
    </section>
    <StoryboardStudy locale={locale} scene={scene} />
    <div className={styles.more}>
      <section>
        <h2>{c.faq}</h2>
        {c.questions.map(([question, answer]) => <details key={question}>
          <summary>{question}<Plus size={19} aria-hidden /></summary>
          <p>{answer}</p>
        </details>)}
      </section>
      <section>
        <h2>{c.related}</h2>
        {(['character-builder', 'angle', 'motion-transfer'] as const).filter(id => id !== 'motion-transfer' || isCreatorToolPublic(id)).map(id => (
          <Link key={id} href={localizePathFromEnglish(locale, '/tools/' + id)} prefetch={false}>
            {directoryCopy(locale).cards[id][0]}<ArrowUpRight size={18} aria-hidden />
          </Link>
        ))}
      </section>
    </div>
  </div>;
}
