import { CinematicArrow } from './ModelCinematicMarks';
import { Suspense } from 'react';
import { Link } from '@/i18n/navigation';
import type { CinematicPresentation } from '../_lib/model-page-cinematic-data';
import type { ModelDecisionData } from '../_lib/model-page-decision-data';
import type { ModelExamplesViewModel } from '../_lib/model-page-examples-view-model';
import type { CinematicGalleryItem } from '../_lib/model-page-cinematic-gallery';
import type { ModelPromptingViewModel } from '../_lib/model-page-prompting-view-model';
import type { ModelKeyframeDemoViewModel } from '../_lib/model-page-keyframe-demo';
import { ModelCinematicSpecialty } from './ModelCinematicSpecialty';
import { ModelCinematicHero } from './ModelCinematicHero';
import { ModelCinematicExamples } from './ModelCinematicExamples';
import { ModelCinematicPrompting } from './ModelCinematicPrompting';
import { ModelCinematicDetails, type CinematicDetailsProps } from './ModelCinematicDetails';
import { ModelCinematicWorkflowProofs } from './ModelCinematicWorkflowProofs';
import { ModelCinematicCapabilities } from './ModelCinematicCapabilities.client';
import { ModelCinematicCreateSection } from './ModelCinematicCreateSection';

type ExamplesProps = Parameters<typeof ModelCinematicExamples>[0];

async function DeferredModelCinematicExamples({ examplesProps, familyExamples }: {
  examplesProps: ExamplesProps;
  familyExamples: Promise<CinematicGalleryItem[]>;
}) {
  return <ModelCinematicExamples {...examplesProps} familyExamples={await familyExamples} />;
}

/** Independent composition. Legacy model sections are deliberately not its visual primitives. */
export function ModelCinematicPage({ presentation, decision, examples, hasRenderedVideos, familyExamples, prompting, details, keyframeDemo }: {
  keyframeDemo?: ModelKeyframeDemoViewModel | null;
  presentation: CinematicPresentation; decision: ModelDecisionData;
  examples: ModelExamplesViewModel; hasRenderedVideos: boolean; familyExamples?: Promise<CinematicGalleryItem[]>;
  prompting: ModelPromptingViewModel; details: CinematicDetailsProps;
}) {
  const { content, capabilities } = presentation;
  const hasCreateSection = Boolean(content.workflows || presentation.createFilm
    || (presentation.examples.showModesInExamples && capabilities));
  const standaloneCapabilities = hasCreateSection ? undefined : capabilities;
  const examplesAnchor = standaloneCapabilities ? '#capabilities' : '#examples';
  const examplesProps: ExamplesProps = {
    presentation, viewModel: examples, hasRenderedVideos,
    ...(hasCreateSection && { excludedJobId: keyframeDemo?.recipe.jobId, galleryOnly: Boolean(content.workflows), sectionId: 'rendered-examples' }),
  };
  const examplesFallback = <ModelCinematicExamples {...examplesProps} />;
  const examplesSection = familyExamples ? <Suspense fallback={examplesFallback}>
    <DeferredModelCinematicExamples examplesProps={examplesProps} familyExamples={familyExamples} />
  </Suspense> : examplesFallback;
  return <div className={`model-cinematic-page model-cinematic-page--${content.variant}`}>
    <ModelCinematicHero presentation={presentation} decision={decision} examplesAnchor={examplesAnchor} />
    <nav className="cinema-nav" aria-label={content.overviewLabel}>
      <div className="cinema-wrap cinema-nav-inner">
        <a href="#top" className="cinema-nav-model">{content.titleLines.join(' ')}</a>
        <div className="cinema-nav-links"><a href="#overview">{content.overviewLabel}</a><a href={examplesAnchor}>{content.examplesLabel}</a>
          {presentation.examples.gallery && (hasCreateSection || standaloneCapabilities) ? <a href={hasCreateSection ? '#rendered-examples' : '#examples'}>{presentation.examples.gallery.navLabel}</a> : null}
          <a href="#prompting">{content.promptingLabel}</a><a href="#specs">{content.detailsLabel}</a>
          {content.scorecard ? <a href="#scorecard">{content.scorecard.navLabel}</a> : null}
          <a href="#decision-pricing">{content.pricingLabel}</a><a href="#faq">FAQ</a></div>
        <Link href={decision.hero.primaryCta.href} prefetch={false} className="cinema-button" data-analytics-event="cta_click" data-analytics-cta-name="open_workspace" data-analytics-cta-location="model_nav" data-analytics-target-family="workspace">{content.primaryLabel}<CinematicArrow disc /></Link>
      </div>
    </nav>
    {standaloneCapabilities ? <div className="cinema-wrap"><ModelCinematicCapabilities copy={standaloneCapabilities} ui={presentation.ui} standalone /></div> : null}
    {content.workflows ? <ModelCinematicWorkflowProofs presentation={presentation} workspaceHref={decision.hero.primaryCta.href} />
      : hasCreateSection ? <ModelCinematicCreateSection presentation={presentation} workspaceHref={decision.hero.primaryCta.href} />
        : examplesSection}
    {content.specialty ? <ModelCinematicSpecialty presentation={presentation} demo={keyframeDemo} /> : null}
    {hasCreateSection && (hasRenderedVideos || presentation.examples.gallery) ? examplesSection : null}
    <ModelCinematicPrompting viewModel={prompting} presentation={presentation} />
    {content.variant === 'video' ? <Suspense fallback={<div className="cinema-wrap cinema-details-pending" role="status"><p>{content.detailsLabel}</p><Link href={decision.pricing.cta.href} prefetch={false}>{decision.pricing.cta.label} ↗</Link></div>}><ModelCinematicDetails {...details} presentation={presentation} /></Suspense> : <ModelCinematicDetails {...details} presentation={presentation} />}
  </div>;
}
