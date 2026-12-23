import { CinematicArrow } from './ModelCinematicMarks';
import Image from 'next/image';
import { resolveCinematicHeroDisplay } from '../_lib/model-page-cinematic-hero-display';
import { Link } from '@/i18n/navigation';
import type { CinematicPresentation } from '../_lib/model-page-cinematic-data';
import type { ModelDecisionData } from '../_lib/model-page-decision-data';
import { ModelCinematicBenefits } from './ModelCinematicBenefits';
import { ModelCinematicHighlights } from './ModelCinematicHighlights';
import { ModelCinematicWorkflowNav } from './ModelCinematicWorkflowNav';
import { ModelCinematicOverview } from './ModelCinematicOverview';
import { ModelCinematicHeroMotion } from './ModelCinematicHeroMotion.client';
import { buildCinematicFamilyLinks } from '../_lib/model-page-cinematic-discovery';

/** Full-bleed opening owned by the opt-in cinematic template. */
export function ModelCinematicHero({ presentation, decision, examplesAnchor = '#examples' }: {
  presentation: CinematicPresentation; decision: ModelDecisionData; examplesAnchor?: '#examples' | '#capabilities';
}) {
  const { content, hero } = presentation;
  const display = presentation.heroDisplay ?? (hero && resolveCinematicHeroDisplay(hero));
  const isVideo = content.variant === 'video';
  const watchPage = hero?.editorialReview && hero.watchHref?.startsWith('/video/') ? hero.watchHref : undefined;
  const soundHref = isVideo && hero?.video?.audio ? watchPage ?? hero.originalVideoHref : undefined;
  const variants = presentation.createFilm || presentation.examples.showModesInExamples
    ? buildCinematicFamilyLinks(content.modelSlug, presentation.locale) : [];
  const framed = !isVideo && Boolean(display && (content.mobileCopyFirst || presentation.imageBriefs));
  const copyFirst = framed && content.mobileCopyFirst === true;
  const overview = content.overview;
  // The landscape Flash poster covers a tall mobile opening; choose its prepared 1280 px copy.
  const mobileSizes = isVideo ? '1200px' : '100vw';
  const desktopSizes = framed ? '55vw' : '100vw';
  const art = hero && display ? <div className="cinema-hero-art"><picture>
      <source media="(max-width: 767px)" type="image/avif" srcSet={display.mobile} sizes={mobileSizes} />
      <source media="(min-width: 768px)" type="image/avif" srcSet={display.desktop} sizes={desktopSizes} />
      <Image src={hero.display.url} width={hero.display.width} height={hero.display.height} alt={hero.title} unoptimized={Boolean(presentation.heroDisplay)}
        loading="eager" fetchPriority="high" sizes={`(max-width: 767px) 100vw, ${desktopSizes}`} className="cinema-hero-image" />
    </picture></div> : null;
  return <section id="top" data-subject-position={hero?.subjectPosition} className={`cinema-hero cinema-hero--${content.variant} cinema-hero--with-overview${display ? '' : ' cinema-hero--briefs'}${framed ? ' cinema-hero--framed' : ''}${copyFirst ? ' cinema-hero--copy-first' : ''}`} aria-labelledby="cinema-model-title">
    {display ? <>
    <link rel="preload" as="image" type="image/avif" media="(max-width: 767px)" imageSrcSet={display.mobile} imageSizes={mobileSizes} fetchPriority="high" />
    <link rel="preload" as="image" type="image/avif" media="(min-width: 768px)" imageSrcSet={display.desktop} imageSizes={desktopSizes} fetchPriority="high" />
    </> : null}
    {copyFirst ? null : art}
    {isVideo && hero?.video ? <ModelCinematicHeroMotion key={hero.video.src} src={hero.video.src} title={hero.title} ui={presentation.ui} autoplay={presentation.media?.heroAutoplay} /> : null}
    <div id="overview" className="cinema-wrap cinema-hero-content">
      <p className="cinema-byline">{content.byline}</p>
      <h1 id="cinema-model-title">{content.titleLines.map((line, index) => <span key={line}>
        {index === 0 && presentation.heroBrandMark
          ? <Image className="cinema-title-mark" src={presentation.heroBrandMark} alt="" aria-hidden="true" width={64} height={64} unoptimized />
          : null}{index ? ' ' : ''}{line}</span>)}</h1>
      <p className="cinema-hero-subtitle">{overview ? overview.titleLines.join(' ') : content.subtitle}</p>
      <p className="cinema-hero-intro">{content.intro}</p>
      <div className="cinema-hero-bottom">
        <div className="cinema-actions">
          <Link href={decision.hero.primaryCta.href} prefetch={false} className="cinema-button" data-analytics-event="cta_click" data-analytics-cta-name="open_workspace" data-analytics-cta-location="model_hero" data-analytics-target-family="workspace">{content.primaryLabel}<CinematicArrow disc /></Link>
          {soundHref && content.watchWithSoundLabel ? <a href={soundHref} target="_blank" rel="noopener noreferrer"
            className="cinema-text-link">{content.watchWithSoundLabel}<CinematicArrow direction="external" /></a> : null}
          <a href={examplesAnchor} className="cinema-text-link">{content.examplesLabel}<CinematicArrow direction="down" /></a>
          {variants.map(variant => <Link key={variant.href} href={variant.href} prefetch={false} className="cinema-text-link">{variant.label}<CinematicArrow /></Link>)}
        </div>
      </div>
      {content.highlights ? <ModelCinematicHighlights items={content.highlights} /> : content.workflows ? <ModelCinematicWorkflowNav workflows={content.workflows} /> : overview ? <ModelCinematicBenefits overview={overview} /> : <dl className="cinema-hero-facts">{content.facts.map(fact => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl>}
    </div>
    {copyFirst ? art : null}
    {hero?.illustrative ? <p className="cinema-hero-attribution">{content.caption}</p> : null}
    <ModelCinematicOverview presentation={presentation} />
  </section>;
}
