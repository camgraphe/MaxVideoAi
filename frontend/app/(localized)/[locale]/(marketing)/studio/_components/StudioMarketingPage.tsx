import { academyCopy } from '@/lib/academy/copy';
import Image from 'next/image';
import { studioGuide } from '@/lib/academy/entry-links';
import NextLink from 'next/link';
import { ArrowRight, Check, MessageCircle, PanelsTopLeft, Sparkles } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/locales';
import type { StudioMarketingCopy } from '../_lib/studio-marketing-copy';
import { StudioDirector } from './StudioDirector';
import styles from './studio-marketing.module.css';

// Real connected-project fixture capture with Milo; no account data or generated balance.
const STUDIO_PREVIEW_IMAGE = '/assets/studio/studio-milo-preview.webp';
const icons = [MessageCircle, Sparkles, PanelsTopLeft];

export function StudioMarketingPage({ copy, locale }: { copy: StudioMarketingCopy; locale: AppLocale }) {
  const entryHref = `/api/studio/marketing-entry?lang=${locale}`;
  if (process.env.MAXVIDEOAI_PUBLIC_PAGES === 'v3') {
    return <StudioDirector locale={locale} entryHref={entryHref} copy={copy} />;
  }
  const preview = (
    <figure className={styles.preview}>
      <Image src={STUDIO_PREVIEW_IMAGE} alt={copy.imageAlt} width={1354} height={832} sizes="(min-width: 1348px) 700px, (min-width: 1000px) 56vw, (min-width: 761px) 50vw, 100vw" priority />
      <figcaption>{copy.imageCaption}</figcaption>
    </figure>
  );
  return <div className={styles.page}>
    <section className={styles.hero} aria-labelledby="studio-title">
      <div className={styles.heroCopy}>
        <p className={styles.eyebrow}><span />{copy.eyebrow}</p>
        <h1 id="studio-title">{copy.title}</h1>
        <p className={styles.introduction}>{copy.introduction}</p>
        <div className={styles.actions}>
          <NextLink className={styles.primary} href={entryHref} prefetch={false} data-analytics-event="cta_click" data-analytics-cta-name="studio_open" data-analytics-cta-location="studio_hero" data-analytics-target-family="studio">{copy.primaryCta}<ArrowRight size={17} aria-hidden="true" /></NextLink>
        </div>
      </div>
      <div className={styles.heroMedia}>
        {preview}
        <div className={styles.brief}><span>{copy.brief.label}</span><p>{copy.brief.body}</p></div>
      </div>
      <div className={styles.entryNotes}>
        <a className={styles.secondary} href="#workflow">{copy.secondaryCta}<span aria-hidden="true">↓</span></a>
        <p className={styles.accessNote}>{copy.accessNote}</p>
        <p className={styles.costNote}>{copy.costNote}</p>
        <Link href="/ai-video-prompt-generator" locale={locale} prefetch={false} className={styles.secondary}>{locale === 'fr' ? 'Milo pour vos prompts' : locale === 'es' ? 'Milo para tus prompts' : 'Milo for your prompts'}<ArrowRight size={15} aria-hidden /></Link>
      </div>
    </section>
    <section className={styles.workflow} id="workflow" aria-labelledby="studio-workflow">
      <p className={styles.eyebrow}>{copy.workflow.eyebrow}</p>
      <h2 id="studio-workflow">{copy.workflow.title}</h2>
      <ol className={styles.steps}>{copy.workflow.steps.map((step, index) => <li key={step.title}>
        <span className={styles.number}>0{index + 1}</span><h3>{step.title}</h3><p>{step.body}</p>
      </li>)}</ol>
    </section>
    <section className={styles.capabilities} aria-labelledby="studio-capabilities">
      <h2 id="studio-capabilities">{copy.capabilities.title}</h2>
      <div className={styles.cards}>{copy.capabilities.items.map((item, index) => {
        const Icon = icons[index];
        return <article key={item.title}><Icon size={23} aria-hidden="true" /><h3>{item.title}</h3><p>{item.body}</p></article>;
      })}</div>
      <div className={styles.control}><Check size={22} aria-hidden="true" /><div><h3>{copy.control.title}</h3><p>{copy.control.body}</p></div></div>
    </section>
    <section className={styles.mcp} aria-labelledby="studio-mcp">
      <div><p className={styles.eyebrow}>MCP</p><h2 id="studio-mcp">{copy.mcp.title}</h2><p>{copy.mcp.body}</p></div>
      <Link href="/mcp" locale={locale} prefetch={false} className={styles.secondary}>{copy.mcp.cta}<ArrowRight size={17} aria-hidden="true" /></Link>
    </section>
    <section className={styles.faq} aria-labelledby="studio-faq"><h2 id="studio-faq">{copy.faq.title}</h2><div>
      {copy.faq.items.map(item => <details key={item.question}><summary>{item.question}<span aria-hidden="true">+</span></summary><p>{item.answer}</p></details>)}
      {(['32', '35', '48'] as const).map(id => {
        const lesson = studioGuide(locale, id);
        return lesson && <div key={id} data-academy-guides="studio">
          <NextLink href={lesson.href} className={styles.secondary} prefetch={false}>{academyCopy[locale].lesson} · {lesson.title}</NextLink>
        </div>;
      })}
    </div></section>
    <section className={styles.closing}><h2>{copy.closing.title}</h2><p>{copy.closing.body}</p>
      <NextLink className={styles.primary} href={entryHref} prefetch={false} data-analytics-event="cta_click" data-analytics-cta-name="studio_open" data-analytics-cta-location="studio_closing" data-analytics-target-family="studio">{copy.primaryCta}<ArrowRight size={17} aria-hidden="true" /></NextLink>
    </section>
  </div>;
}
