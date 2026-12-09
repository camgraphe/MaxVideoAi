import type { CinematicPresentation } from '../_lib/model-page-cinematic-data';
import Image from 'next/image';
import { Link } from '@/i18n/navigation';
import { CinematicArrow, CinematicPlus } from './ModelCinematicMarks';
import type { ModelExamplesViewModel } from '../_lib/model-page-examples-view-model';
import { ModelCinematicAsset, ModelCinematicPrompt } from './ModelCinematicAsset';
import { ModelCinematicCompare, ModelCinematicCutout } from './ModelCinematicCompare.client';
import { ModelCinematicGallery } from './ModelCinematicGallery.client';
import { buildCinematicGalleryItems, selectCinematicExampleItems, type CinematicGalleryItem } from '../_lib/model-page-cinematic-gallery';
import { ModelCinematicDetailCrop } from './ModelCinematicZoom.client';
import { imageEditorialPresetHref } from '@/lib/image/editorial-presets';
import { ModelDecisionCopyButton } from './ModelDecisionCopyButton.client';
import { ModelCinematicPreviewFilm } from './ModelCinematicPreviewFilm';
import { isCinematicPreviewMediaUrl } from '../_lib/model-page-cinematic-editorial-review';

export function ModelCinematicExamples({ presentation, viewModel, hasRenderedVideos, familyExamples = [], galleryOnly = false, excludedJobId, sectionId }: {
  presentation: CinematicPresentation; viewModel: ModelExamplesViewModel; hasRenderedVideos: boolean; galleryOnly?: boolean; excludedJobId?: string;
  familyExamples?: CinematicGalleryItem[]; sectionId?: 'examples' | 'rendered-examples';
}) {
  const { assets, examples, imageBriefs, ui } = presentation;
  const galleryItems = hasRenderedVideos ? selectCinematicExampleItems(presentation, viewModel.decision.items, excludedJobId) : [];
  const gallery = galleryItems.length === 0 ? examples.gallery : undefined;
  const familyGallery = familyExamples.length > 0 ? examples.gallery : undefined;
  const preview = gallery && !familyGallery ? assets.find(asset => asset.id === gallery.previewAssetId) : undefined;
  const emptyGallery = gallery && !familyGallery && (preview || !gallery.previewLabel) ? gallery : undefined;
  const showGallery = Boolean(familyGallery) || (hasRenderedVideos && (galleryItems.length > 0 || !emptyGallery));
  const proofPanels = galleryOnly ? [] : examples.panels.filter(panel => !panel.placement || panel.placement === 'examples');
  return <section id={sectionId ?? (galleryOnly ? 'rendered-examples' : 'examples')} className="cinema-examples" aria-label={examples.title ?? viewModel.section.title}>
    {viewModel.anchorId !== 'examples' && viewModel.anchorId !== 'rendered-examples' ? <span id={viewModel.anchorId} /> : null}
    {emptyGallery ? <div className={`cinema-gallery-bridge${preview ? '' : ' cinema-gallery-bridge--text'}`}><div className="cinema-wrap cinema-gallery-bridge-inner">
      {preview ? <figure><Image src={preview.display.url} width={preview.display.width} height={preview.display.height} alt={preview.title}
        sizes="(min-width: 768px) 200px, 35vw" loading="lazy" unoptimized={isCinematicPreviewMediaUrl(preview.display.url)} /><figcaption>{emptyGallery.previewLabel}</figcaption></figure> : null}
      <div><p className="cinema-eyebrow">{emptyGallery.navLabel}</p><h2>{emptyGallery.title}</h2><p>{emptyGallery.intro}</p>
        {viewModel.decision.examplesLinkHref ? <Link href={viewModel.decision.examplesLinkHref} prefetch={false} className="cinema-source-link" data-analytics-event="cta_click" data-analytics-cta-name="see_examples" data-analytics-cta-location="model_related" data-analytics-target-family="examples">{emptyGallery.linkLabel}<CinematicArrow /></Link> : null}
      </div>
    </div></div> : null}
    {showGallery ? <ModelCinematicGallery title={familyGallery?.title ?? viewModel.section.title}
      items={familyGallery ? familyExamples : buildCinematicGalleryItems(galleryItems, presentation.content.modelSlug, presentation.locale)} ui={ui}
      examplesHref={viewModel.decision.examplesLinkHref} examplesLabel={familyGallery?.linkLabel ?? viewModel.decision.viewAllLabel} /> : null}
    {examples.source ? <div className="cinema-wrap cinema-examples-source">
      <p>{examples.provenance}</p>
      <a href={examples.source.href} className="cinema-source-link" target="_blank" rel="noopener noreferrer">{examples.source.label}<CinematicArrow direction="external" /></a>
    </div> : null}
    {!galleryOnly && presentation.previewFilm && presentation.previewFilm.placement !== 'create'
      ? <ModelCinematicPreviewFilm film={presentation.previewFilm} ui={ui} /> : null}
    {examples.imageGallery && proofPanels.length ? <nav className="cinema-wrap cinema-image-proof-gallery" aria-labelledby="cinema-image-proof-title">
      <header className="cinema-section-heading"><h2 id="cinema-image-proof-title">{examples.imageGallery.title}</h2><p>{examples.imageGallery.intro}</p></header>
      <ul>{proofPanels.map(panel => {
        const preview = assets.find(asset => asset.id === panel.assetIds.at(-1))!;
        const thumbLayout = panel.layout === 'cutout' ? ' cinema-image-proof-thumb--alpha'
          : preview.display.height > preview.display.width ? ' cinema-image-proof-thumb--portrait' : '';
        return <li key={panel.id}><a href={`#proof-${panel.id}`}>
          <div className={`cinema-image-proof-thumb${thumbLayout}`}>
            <Image src={preview.display.url} width={preview.display.width} height={preview.display.height} alt=""
              loading="lazy" sizes="(min-width: 1200px) 300px, (min-width: 768px) 25vw, 45vw" />
          </div>
          <span>{panel.eyebrow}<CinematicArrow direction="down" /></span>
        </a></li>;
      })}</ul>
    </nav> : null}
    {proofPanels.map((panel, index) => {
      const selected = panel.assetIds.map(id => assets.find(asset => asset.id === id)!);
      const portrait = panel.layout === 'feature' && selected.length === 1 && !selected[0].editorialReview && selected[0].display.height > selected[0].display.width;
      const series = panel.layout === 'series';
      const mediaClass = series ? 'cinema-media-grid cinema-media-grid--series' : selected.length > 1 ? 'cinema-media-grid' : undefined;
      return <article id={`proof-${panel.id}`} key={panel.id} className={`cinema-panel cinema-panel--${panel.layout}${index === 0 && !hasRenderedVideos ? ' cinema-panel--opening' : ''}${portrait ? ' cinema-panel--portrait' : ''}${index % 2 === 1 && panel.layout !== 'cutout' ? ' cinema-panel--quiet' : ''}`} aria-labelledby={`cinema-${panel.id}`}><div className="cinema-wrap cinema-panel-inner">
        <header className="cinema-panel-heading"><div><p className="cinema-eyebrow">{panel.eyebrow}</p><h2 id={`cinema-${panel.id}`}>{panel.title}</h2></div><p>{panel.body}</p></header>
        <div className="cinema-panel-media">
          {panel.layout === 'edit' ? <ModelCinematicCompare assets={selected} ui={ui} note={panel.note} />
            : panel.layout === 'cutout' ? <><ModelCinematicCutout asset={selected[0]} ui={ui} /><ModelCinematicPrompt asset={selected[0]} ui={ui} /></>
            : <div className={mediaClass}>{selected.map(asset => <ModelCinematicAsset key={asset.id} asset={asset} ui={ui} compact={selected.length > 1 || portrait || panel.layout === 'poster'} inspect={portrait}
              sizes={series ? '(min-width: 1440px) 420px, (min-width: 900px) 31vw, 90vw' : undefined}
              plan={examples.shotPlans?.find(plan => plan.assetId === asset.id)} />)}</div>}
        </div>
        {portrait ? <div className="cinema-portrait-inspection"><ModelCinematicDetailCrop asset={selected[0]} ui={ui} /><p className="cinema-panel-note">{panel.note}</p></div> : panel.layout !== 'edit' ? <p className="cinema-panel-note">{panel.note}</p> : null}
        {panel.layout === 'cutout' && panel.downloadLabel ? <a href={selected[0].original.url} download className="cinema-source-link cinema-series-action">{panel.downloadLabel}<CinematicArrow direction="down" /></a> : null}
        {panel.recipe ? <Link href={imageEditorialPresetHref(presentation.content.modelSlug, panel.recipe.id, presentation.locale)}
          prefetch={false} className="cinema-button cinema-series-action" data-analytics-event="cta_click"
          data-analytics-cta-name="open_workspace" data-analytics-cta-location="model_examples"
          data-analytics-target-family="workspace">{panel.recipe.label}<CinematicArrow disc /></Link> : null}
      </div></article>;
    })}
    {imageBriefs && imageBriefs.items.length > 0 && !galleryOnly ? <div className="cinema-wrap cinema-image-briefs">
      <header className="cinema-section-heading"><h2>{imageBriefs.title}</h2><p>{imageBriefs.intro}</p></header>
      <div className="cinema-image-brief-grid">{imageBriefs.items.map(brief => <article key={brief.recipeId} id={brief.recipeId} className="cinema-image-brief">
        <p className="cinema-eyebrow">{brief.use}</p>
        <h3>{brief.title}</h3>
        <p>{brief.body}</p>
        <p className="cinema-image-brief-settings">{brief.settings}</p>
        <div className="cinema-image-brief-action">
          <Link href={brief.href} prefetch={false} className="cinema-source-link" data-analytics-event="cta_click" data-analytics-cta-name="reuse_example"
            data-analytics-cta-location="model_examples" data-analytics-target-family="workspace">{ui.reuse}<CinematicArrow /></Link>
        </div>
        <details className="cinema-disclosure"><summary>{ui.prompt}<CinematicPlus /></summary><div>
          <pre className="cinema-image-brief-prompt" lang="en">{brief.prompt}</pre>
          <ModelDecisionCopyButton copyText={brief.prompt} label={ui.copy} copiedLabel={ui.copied} analyticsLocation="model_examples" />
        </div></details>
      </article>)}</div>
    </div> : null}
  </section>;
}
