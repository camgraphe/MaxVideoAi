import React from 'react';
import Image from 'next/image';
import { ArrowUpRight, Plus } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import { localizePathFromEnglish } from '@/lib/i18n/paths';
import { isCreatorToolPublic } from '@/lib/toolbox/creator-availability';
import { buildMarketingServiceJsonLd } from '@/lib/seo/marketingServiceJsonLd';
import { ToolCitation } from '../../../landing/ToolCitation';
import { ToolGuideBar } from '../../../landing/ToolGuideBar';
import { buildToolBreadcrumbJsonLd, buildToolHowToJsonLd, serializeJsonLd } from '../../../landing/tool-marketing-json-ld';
import { recastMethodCopy } from '../../_lib/recast-method-copy';
import { recastGuide } from './recast-guide';
import { RecastChoice } from './RecastChoice.client';
import styles from './recast-guide.module.css';

export const RECAST_ILLUSTRATION = '/assets/tools/atelier-v1/encore.webp';

export function RecastLandingPage({ locale }: { locale: AppLocale }) {
  const c = recastGuide(locale);
  const labels = recastMethodCopy(locale);
  const canonicalUrl = 'https://maxvideoai.com' + localizePathFromEnglish(locale, '/tools/recast');
  const schema = [
    buildToolBreadcrumbJsonLd({ locale, canonicalUrl, breadcrumb: { home: c.home, tools: c.tools, current: 'Recast' } }),
    buildMarketingServiceJsonLd({ name: 'MaxVideoAI Recast', description: c.intro, serviceType: c.service, url: canonicalUrl }),
    buildToolHowToJsonLd({ canonicalUrl, name: c.how, description: c.intro, steps: c.steps }),
  ];
  return <div className={`container-page ${styles.page}`}>
    {schema.map(item => <script type="application/ld+json" key={item['@type']} dangerouslySetInnerHTML={{ __html: serializeJsonLd(item) }} />)}
    <ToolGuideBar locale={locale} active="recast" current="Recast" all={c.tools} />
    <section className={styles.lead}>
      <div className={styles.intro}>
        <h1>{c.heading}</h1>
        <p>{c.intro}</p>
      </div>
      <RecastChoice locale={locale} copy={{ performance: c.performance, match: c.match, direct: c.direct, open: c.open }} />
      <figure className={styles.visual}>
        <div>
          <Image src={RECAST_ILLUSTRATION} alt={c.alt} fill priority
            sizes="(max-width: 860px) 94vw, (min-width: 1350px) 842px, 62vw" />
          <div className={styles.cast}>
            <Image src="/assets/tools/atelier-v1/casting.webp" alt={c.castAlt} fill
              sizes="(max-width: 860px) 32vw, (min-width: 1350px) 290px, 21vw" />
          </div>
        </div>
        <figcaption><strong>{c.example}</strong><q>{c.cue}</q></figcaption>
      </figure>
    </section>
    <section className={styles.compare} id="compare-methods" aria-labelledby="compare-methods-title">
      <h2 id="compare-methods-title">{c.compare}</h2>
      <p>{c.answer}</p>
      <table aria-labelledby="compare-methods-title">
        <thead><tr><th scope="col">{c.shot}</th><th scope="col">{labels.match}</th><th scope="col">{labels.direct}</th></tr></thead>
        <tbody>
          {c.rows.map(([match, direct], i) => <tr key={c.columns[i]}>
            <th scope="row">{c.columns[i]}</th><td>{match}</td><td>{direct}</td>
          </tr>)}
        </tbody>
      </table>
      <ToolCitation locale={locale} id="recast" fragment="compare-methods"/>
    </section>
    <div className={styles.more}>
      <section>
        <h2>{c.how}</h2>
        <ol>{c.steps.map((step, index) => <li id={`step-${index + 1}`} key={step.title}>
          <span aria-hidden>{index + 1}</span><div><h3>{step.title}</h3><p>{step.body}</p></div>
        </li>)}</ol>
      </section>
      <section>
        <h2>{c.before}</h2>
        {c.questions.map(([question, answer]) => <details key={question}>
          <summary>{question}<Plus size={19} aria-hidden /></summary>
          <p>{answer}</p>
        </details>)}
        <a href={localizePathFromEnglish(locale, '/tools/character-builder')}>
          {c.character} <ArrowUpRight size={18} aria-hidden />
        </a>
        <p>{c.characterBody}</p>
        {isCreatorToolPublic('motion-transfer') ? <>
          <a href={localizePathFromEnglish(locale, '/tools/motion-transfer')}>
            {c.motion} <ArrowUpRight size={18} aria-hidden />
          </a>
          <p>{c.motionBody}</p>
        </> : null}
      </section>
    </div>
  </div>;
}
