import React from 'react';
import { ArrowUpRight, Plus } from 'lucide-react';
import Link from 'next/link';
import type { AppLocale } from '@/i18n/locales';
import { localizePathFromEnglish } from '@/lib/i18n/paths';
import { buildMarketingServiceJsonLd } from '@/lib/seo/marketingServiceJsonLd';
import { storyboardExample } from '@/lib/storyboard-example';
import { ToolGuideBar } from '../../landing/ToolGuideBar';
import { ToolCitation } from '../../landing/ToolCitation';
import { buildToolBreadcrumbJsonLd, buildToolHowToJsonLd, serializeJsonLd } from '../../landing/tool-marketing-json-ld';
import { isCreatorToolPublic } from '@/lib/toolbox/creator-availability';
import { directoryCopy } from '../../tool-directory';
import { storyboardGuide } from './storyboard-guide';
import { walkthrough } from './storyboard-walkthrough';
import { StoryboardStudy } from './StoryboardStudy';
import { StoryboardSequence } from './StoryboardSequence.client';
import styles from './storyboard-guide.module.css';

export function StoryboardLandingPage({ locale }: { locale: AppLocale }) {
  const c = storyboardGuide(locale);
  const scene = storyboardExample(locale);
  const canonicalUrl = 'https://maxvideoai.com' + localizePathFromEnglish(locale, '/tools/storyboard');
  const name = c.heading.join(' ');
  const schema = [
    buildToolBreadcrumbJsonLd({ locale, canonicalUrl, breadcrumb: { home: c.home, tools: c.tools, current: name } }),
    buildMarketingServiceJsonLd({ name, description: c.intro, serviceType: c.service, url: canonicalUrl }),
    buildToolHowToJsonLd({ canonicalUrl, name: c.guide, description: c.intro, steps: c.steps }),
  ];
  return <div className={styles.page}>
    {schema.map(item => <script type="application/ld+json" key={item['@type']} dangerouslySetInnerHTML={{ __html: serializeJsonLd(item) }} />)}
    <StoryboardSequence locale={locale} scene={scene}
      labels={{ ...c.player, ...walkthrough(locale), exampleLabel: c.art, frameNotice: c.art, outputTitle: scene.title,
        previous: c.previous, next: c.next, shots: c.shots, create: c.create, tryScene: c.tryScene, heading: c.heading, intro: c.intro }}
      navigation={<ToolGuideBar locale={locale} active="storyboard" current="Storyboard Maker" all={c.tools} />}
      steps={<>
        <h2>{c.guide}</h2>
        <ol>{c.steps.map((step, index) => <li id={`step-${index + 1}`} key={step.title}>
          <h3>{step.title}</h3>
          <p>{step.body}</p>
        </li>)}</ol>
      </>}
    />
    <StoryboardStudy locale={locale} />
    <div className={styles.more}>
      <section id="storyboard-pricing" className={styles.pricing} aria-labelledby="storyboard-price-title">
        <h2 id="storyboard-price-title">{c.pricing.title}</h2>
        <p>{c.pricing.sheet}</p>
        <p>{c.pricing.pair}</p>
        <p>{c.pricing.separate}</p>
        <div className={styles.priceActions}>
          <Link href={`/app/tools/storyboard?lang=${locale}`} prefetch={false}
            data-analytics-event="tool_cta_click" data-analytics-tool-name="storyboard"
            data-analytics-tool-surface="public" data-analytics-cta-location="storyboard_pricing">
            {c.pricing.link} <ArrowUpRight size={17} aria-hidden />
          </Link>
          <ToolCitation locale={locale} id="storyboard" fragment="storyboard-pricing" linkOnly />
        </div>
      </section>
      <section className={styles.questions}>
        <h2>{c.faq}</h2>
        {c.questions.map(([question, answer]) => <details key={question}>
          <summary>{question}<Plus size={19} aria-hidden /></summary>
          <p>{answer}</p>
        </details>)}
      </section>
      <section className={styles.related}>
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
