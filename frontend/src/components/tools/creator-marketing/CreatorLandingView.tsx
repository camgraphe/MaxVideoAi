import { ToolDecision } from '@/components/tools/landing/ToolDecision';
import React from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowRight, ChevronDown, Plus } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import { localizePathFromEnglish } from '@/lib/i18n/paths';
import { getReleasedCreatorToolIds, isCreatorToolPublic, type CreatorToolId } from '@/lib/toolbox/creator-availability';
import { buildMarketingServiceJsonLd } from '@/lib/seo/marketingServiceJsonLd';
import { buildToolBreadcrumbJsonLd, serializeJsonLd } from '../landing/tool-marketing-json-ld';
import { CreatorWorkflowDemo } from './CreatorWorkflowDemo.client';
import { getVideoBlurChoicesCopy, VideoBlurChoices } from './VideoBlurChoices';
import { VideoFocusIllustration } from './VideoFocusIllustration';
import { ToolGuideBar } from '../landing/ToolGuideBar';
import { CREATOR_HERO_SIZES, CreatorArtwork } from './CreatorArtwork';
import { CreatorToolMark } from './CreatorIllustrations';
import { getCreatorGuideCopy } from './creator-guide-intros';
import { getCreatorMarketingCopy, getCreatorMarketingLabels } from './creator-copy';
import { getCreatorDetailCopy } from './creator-detail-copy';

/** Pure view; route admission and preview fixtures remain outside presentation. */
export function CreatorLandingView({ id, locale, publicReleased = isCreatorToolPublic(id), illustrated = false }: {
  id: CreatorToolId;
  locale: AppLocale;
  publicReleased?: boolean;
  illustrated?: boolean;
}) {
  const guide = publicReleased && illustrated;
  const content = getCreatorGuideCopy(locale, id, guide), labels = getCreatorMarketingLabels(locale);
  const detail = getCreatorDetailCopy(locale), toolDetail = detail.tools[id];
  const canonicalUrl = `https://maxvideoai.com${localizePathFromEnglish(locale, `/tools/${id}`)}`;
  const related = getReleasedCreatorToolIds().filter(tool => tool !== id);
  const hasIllustratedHero = id === 'subtitles' || id === 'lip-sync';
  const focus = id === 'video-focus-fix';
  const videoHero = id === 'product-video-editor';
  const showDemoFirst = guide && (id === 'motion-transfer' || id === 'product-photo-editor');
  const summary = (
    <div className="creator-flow-summary">
      {[[labels.inputs, content.input], [labels.settings, content.adjustment], [labels.result, content.output]].map(([title, body]) => (
        <div key={title}><h2>{title}</h2><p>{body}</p></div>
      ))}
    </div>
  );
  const appHref = `/app/tools/${id}?lang=${locale}`;
  const cta = (location: string) => <a className="creator-primary" href={appHref} data-analytics-event="tool_cta_click" data-analytics-tool-name={id.replace(/-/g, '_')} data-analytics-tool-surface="public" data-analytics-cta-location={location}>{toolDetail.action}<ArrowRight aria-hidden="true" size={20}/></a>;
  const motionCta = () => <Link className="creator-primary creator-primary--motion" href={`/app/tools/fix-blur?lang=${locale}`} prefetch={false}>{getVideoBlurChoicesCopy(locale).motionAction}<ArrowRight aria-hidden="true" size={20} /></Link>;
  return <div className="creator-tools-page" data-creator-tool={id} data-guide={guide ? 'v3' : undefined}>
    {guide && <ToolGuideBar locale={locale} active={id} current={content.name} all={labels.tools} />}
    <section className={`creator-hero${hasIllustratedHero || focus ? '' : ' creator-hero--editorial'}`}>
      <div className="creator-hero-copy">
        {!guide && <nav className="creator-breadcrumb" aria-label={labels.tools}><a href={localizePathFromEnglish(locale, '/tools')}>{labels.tools}</a><span aria-hidden="true">/</span><span>{content.name}</span></nav>}
        <h1>{content.title}</h1>
        <p className="creator-intro">{content.intro}</p>
        <div className={focus ? 'creator-actions video-blur-actions' : 'creator-actions'}>{cta('creator_tool_hero')}{focus ? motionCta() : <a className="creator-text-link" href="#workflow">{labels.how}<ArrowDown aria-hidden="true" size={17}/></a>}</div>
      </div>
      {hasIllustratedHero ? <figure className="creator-hero-art"><CreatorArtwork id={id} alt={toolDetail.artAlt} priority sizes={CREATOR_HERO_SIZES}/><figcaption>{labels.illustration}</figcaption></figure> : null}
      {focus ? <div className="creator-demo-container"><VideoFocusIllustration locale={locale} alt={toolDetail.artAlt} /></div> : null}
      {videoHero ? <div className="creator-demo-container creator-video-hero"><CreatorWorkflowDemo id={id} labels={labels} locale={locale}/></div> : null}
    </section>

    {focus ? <VideoBlurChoices locale={locale} /> : null}
    {showDemoFirst ? (
      <details className="creator-brief">
        <summary>
          {locale === 'fr' ? 'Fichiers, réglages et résultat' : locale === 'es' ? 'Archivos, ajustes y resultado' : 'Files, settings and output'}
          <ChevronDown size={16} aria-hidden />
        </summary>
        {summary}
      </details>
    ) : summary}

    <section id="workflow" className="creator-workflow">
      {id === 'product-photo-editor' ? <div className="creator-demo-container"><CreatorWorkflowDemo id={id} labels={labels} locale={locale}/></div> : null}
      <div className="creator-workflow-copy"><h2>{toolDetail.title}</h2><p className="creator-section-intro">{toolDetail.intro}</p>
        <ol>{content.steps.map((step, index) => <li key={step}><span aria-hidden="true">0{index + 1}</span><div><h3>{toolDetail.steps[index]}</h3><p>{step}</p></div></li>)}</ol>
      </div>
      {!focus && !videoHero && id !== 'product-photo-editor' ? (
        <div className="creator-demo-container">
          <CreatorWorkflowDemo id={id} labels={labels} locale={locale} pairedMotionInputs={guide && id === 'motion-transfer'} />
        </div>
      ) : null}
    </section>

    {publicReleased && <ToolDecision locale={locale} id={id} />}
    <section className="creator-continuation">
      <div>
        <h2>{videoHero ? detail.productEdit.title : detail.continuationTitle}</h2>
        {videoHero ? (
          <p>
            {detail.productEdit.lead}{' '}
            <Link href={localizePathFromEnglish(locale, '/studio') + '#change-a-shot'} prefetch={false}
              className="underline underline-offset-4">{detail.productEdit.link}</Link>.
          </p>
        ) : <p>{id === 'subtitles' ? detail.captionContinuation : detail.continuationBody}</p>}
      </div>
      <ol aria-label={videoHero ? detail.productEdit.title : detail.continuationTitle}>
        <li>{detail.media}</li>
        <li><ArrowRight aria-hidden="true"/>{detail.studio}</li>
        <li><ArrowRight aria-hidden="true"/>{videoHero ? detail.productEdit.preview : detail.export}</li>
      </ol>
    </section>

    <section className="creator-limits"><h2>{labels.limits}</h2><ul>{content.limits.map(limit => <li key={limit}>{limit}</li>)}</ul></section>
    <section className="creator-faq" aria-label={labels.faq}>{content.questions.map(question => <details key={question.question}><summary>{question.question}<Plus aria-hidden="true" size={22}/></summary><p>{question.answer}</p></details>)}</section>
    <div className="creator-final-action">{focus ? <div className="video-blur-actions">{cta('creator_tool_final')}{motionCta()}</div> : cta('creator_tool_final')}</div>
    {related.length ? <section className="creator-related"><h2>{labels.related}</h2><div>{related.map(tool => <a key={tool} href={localizePathFromEnglish(locale, `/tools/${tool}`)}><CreatorToolMark id={tool}/><span>{getCreatorMarketingCopy(locale, tool).name}<ArrowRight aria-hidden="true" size={18}/></span></a>)}</div></section> : null}
    {publicReleased ? <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(buildToolBreadcrumbJsonLd({ locale, canonicalUrl, breadcrumb: { home: labels.home, tools: labels.tools, current: content.name } })) }}/><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(buildMarketingServiceJsonLd({ name: content.name, description: content.description, url: canonicalUrl, serviceType: content.name })) }}/></> : null}
  </div>;
}
