import { cinematicVideoPromptLinks, cinematicRecipeLinks } from '../_lib/model-page-workflow-proofs';
import { Link } from '@/i18n/navigation';
import NextLink from 'next/link';
import Image from 'next/image';
import type { ModelPromptingViewModel } from '../_lib/model-page-prompting-view-model';
import type { CinematicPresentation } from '../_lib/model-page-cinematic-data';
import { isCinematicPreviewMediaUrl } from '../_lib/model-page-cinematic-editorial-review';
import { ModelDecisionCopyButton } from './ModelDecisionCopyButton.client';
import { ModelCinematicPromptAssistant } from './ModelCinematicPromptAssistant';
import { ModelCinematicAsset } from './ModelCinematicAsset';
import { ModelCinematicFilm } from './ModelCinematicFilm.client';
import { ModelCinematicPromptRecipe } from './ModelCinematicPromptRecipe';
import { ModelCinematicVideoPrompt } from './ModelCinematicVideoPrompt.client';
import { CinematicArrow, CinematicPlus } from './ModelCinematicMarks';

export function ModelCinematicPrompting({ viewModel: vm, presentation }: { viewModel: ModelPromptingViewModel; presentation: CinematicPresentation }) {
  const { content, assets, examples, ui, assistantHref } = presentation;
  const panel = examples.panels.find(item => item.placement === 'prompting');
  const asset = vm.promptFilm ?? assets.find(item => item.id === panel?.assetIds[0]);
  const draft = !asset && vm.demo?.illustration ? vm.demo : null;
  const illustration = draft?.illustration;
  const plan = examples.shotPlans?.find(item => item.assetId === asset?.id);
  const prompt = plan ? plan.prompt ?? vm.demo?.prompt ?? `${ui.animateFrame} ${plan.motion}\n${ui.sound}: ${plan.sound}` : asset?.prompt;
  const filmFrame = asset?.videoCreation && !asset.video;
  const videoDetails = asset && !asset.editorialReview && (plan || filmFrame) && prompt && content.workflows ? <ModelCinematicVideoPrompt title={asset.title}
    prompt={prompt} note={plan?.proofNote ?? content.workflows.promptNote} imageDetailsLabel={content.workflows.imageDetailsLabel}
    ui={ui} asset={asset.video || filmFrame ? undefined : asset} creation={asset.videoCreation ?? cinematicVideoPromptLinks(assistantHref, asset.id)} /> : undefined;
  const showPromptLibrary = vm.section.showPromptLibrary === true;
  const promptEntries = vm.tabs.items.map(item => <article key={item.id}>
    {item.video ? <div className="cinema-prompt-recipe-media">
      <ModelCinematicFilm video={item.video.src} poster={item.video.poster} title={item.title} ui={ui} mask="gallery"
        unoptimizedPoster={isCinematicPreviewMediaUrl(item.video.poster)} hasAudio={item.video.audio} />
    </div> : null}
    {showPromptLibrary ? <p className="cinema-prompt-recipe-mode">{item.label}</p> : null}
    <ModelCinematicVideoPrompt title={item.title} triggerLabel={item.triggerLabel ?? item.title} triggerAriaLabel={item.triggerLabel}
      prompt={item.copy} promptLanguage={item.language}
      note={[item.description, vm.tabs.notesById[item.id]].filter(Boolean).join(' ')} imageDetailsLabel={ui.sourcePrompt}
      ui={item.matchPublicExample || item.video ? ui : { ...ui, videoPrompt: ui.promptTemplate, copyVideo: vm.ui.copyTemplate }}
      creation={cinematicRecipeLinks(item.exampleLinks?.usePromptHref, presentation.locale)} />
    {showPromptLibrary && item.description ? <p className="cinema-prompt-recipe-description">{item.description}</p> : null}
    {item.exampleLinks?.exampleHref ? <Link href={item.exampleLinks.exampleHref} prefetch={false} className="cinema-source-link">{vm.ui.viewRender}<CinematicArrow /></Link> : null}
  </article>);
  const promptLibrary = promptEntries.length ? <div className={`cinema-prompt-recipes${showPromptLibrary ? ' cinema-prompt-recipes--visible' : ''}`}>
    <h3>{ui.promptLibrary}</h3>
    {showPromptLibrary ? <div className="cinema-prompt-recipe-grid">{promptEntries}</div> : promptEntries}
  </div> : null;
  return <section id="prompting" className="cinema-prompting cinema-section"><div className="cinema-wrap">
    <header className="cinema-section-heading"><div><p className="cinema-eyebrow">{content.promptingLabel}</p><h2>{vm.section.title}</h2></div><p>{vm.section.intro}</p></header>
    <div className={asset || illustration ? 'cinema-prompt-lab' : undefined}>
      {asset && (prompt || asset.editorialReview) ? <div className="cinema-prompt-proof"><ModelCinematicAsset heading="h3" asset={asset} ui={ui} plan={plan} compact details={videoDetails} />
        {prompt && !plan && !filmFrame && !asset.editorialReview ? <div className="cinema-prompt-reuse">
          {asset.creation ? <NextLink href={asset.creation.href} prefetch={false} className="cinema-button" data-analytics-event="cta_click" data-analytics-cta-name="reuse_example" data-analytics-cta-location="model_prompt_guide" data-analytics-target-family="workspace">{ui.reuse}<CinematicArrow /></NextLink> : null}
          <ModelDecisionCopyButton copyText={prompt} label={ui.copy} copiedLabel={ui.copied} analyticsLocation="model_prompt_guide" />
          {asset.creation ? <NextLink href={asset.creation.refineHref} prefetch={false} className="cinema-source-link" data-analytics-event="cta_click" data-analytics-cta-name="milo_try" data-analytics-cta-location="model_prompt_guide" data-analytics-target-family="workspace">{ui.refine}<CinematicArrow direction="external" /></NextLink> : null}
        </div> : null}
        {plan && vm.recipe ? <p className="cinema-prompt-scene">{vm.recipe.excerpt}</p> : null}
      </div> : null}
      {draft && illustration ? <div className="cinema-prompt-proof">
        <figure className="cinema-asset cinema-asset--compact" data-media-kind="illustration">
          <div className="cinema-asset-image">
            <Image src={illustration.url} width={illustration.width} height={illustration.height} alt={illustration.alt}
              loading="lazy" sizes="(min-width: 900px) 48vw, 90vw" />
          </div>
          <figcaption><h3>{draft.title}</h3><p>{illustration.credit}</p></figcaption>
        </figure>
        <ModelCinematicVideoPrompt title={draft.title} triggerLabel={draft.promptLabel} prompt={draft.prompt}
          note={draft.notes.join(' ')} imageDetailsLabel={ui.sourcePrompt}
          ui={{ ...ui, videoPrompt: ui.promptTemplate, copyVideo: vm.ui.copyTemplate }} />
      </div> : null}
      <div className="cinema-prompt-method">
        {vm.recipe ? <ModelCinematicPromptRecipe recipe={vm.recipe} excerpt={!plan} /> : <div className="cinema-workflow">{vm.referenceWorkflows.map((item, index) => <article key={item.title}><span className="cinema-step">{String(index + 1).padStart(2, '0')}</span><h3>{item.title}</h3><p>{item.body}</p></article>)}</div>}
      </div>
    </div>
    {showPromptLibrary ? promptLibrary : null}
    <ModelCinematicPromptAssistant copy={content.promptAssistant} href={assistantHref} />
    <div className="cinema-prompt-followup"><details className="cinema-disclosure"><summary>{vm.ui.global}<CinematicPlus /></summary><div>
      {vm.recipe ? <div className="cinema-prompt-notes">{vm.referenceWorkflows.map(item => <article key={item.title}><h3>{item.title}</h3><p>{item.body}</p></article>)}</div> : null}
      <ul>{vm.globalPrinciples.map(item => <li key={item}>{item}</li>)}</ul>{vm.section.tip ? <p>{vm.section.tip}</p> : null}
      {showPromptLibrary ? null : promptLibrary}
    </div></details>{vm.section.guide ? <a className="cinema-source-link" href={vm.section.guide.href} target="_blank" rel="noopener noreferrer">{vm.section.guide.label} ↗</a> : null}</div>

  </div></section>;
}
