import Image from 'next/image';
import { Link } from '@/i18n/navigation';
import type { CinematicCapabilities } from '../_lib/model-page-capabilities';
import type { CapabilityDemoAsset } from '../_lib/model-page-capability-demo-media';
import type { CinematicPresentation } from '../_lib/model-page-cinematic-data';
import { ModelCinematicFilm } from './ModelCinematicFilm.client';
import { ModelCinematicVideoPrompt } from './ModelCinematicVideoPrompt.client';
import { CinematicArrow } from './ModelCinematicMarks';

type Props = {
  copy: CinematicCapabilities;
  ui: CinematicPresentation['ui'];
  locale: CinematicPresentation['locale'];
};

function ProofMedia({ asset, label, ui, locale }: { asset: CapabilityDemoAsset; label: string } & Pick<Props, 'ui' | 'locale'>) {
  const protectedSource = asset.src.startsWith('/api/preview-media/');
  const duration = 'durationSeconds' in asset
    ? new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(asset.durationSeconds) + ' s'
    : null;
  return <figure className={`cinema-capability-proof-asset cinema-capability-proof-asset--${asset.kind}`}>
    {asset.kind === 'image' ? <Image src={asset.src} alt={label} width={asset.width} height={asset.height}
      sizes="(min-width: 900px) 25vw, 46vw" loading="lazy" unoptimized={protectedSource} />
      : asset.kind === 'audio' ? <audio controls preload="none" aria-label={label} src={asset.src} />
        : <ModelCinematicFilm video={asset.src} poster={asset.poster} title={label} mask="frame" ui={ui}
          unoptimizedPoster={asset.poster.startsWith('/api/preview-media/')} hasAudio={asset.audio} />}
    <figcaption><span>{label}</span>{duration ? <small>{duration}{asset.kind === 'video' ? ` · ${asset.height}p` : ''}</small> : null}</figcaption>
  </figure>;
}

/** Render the actual workflow inputs and outcomes in document order. */
export function ModelCinematicCapabilityProofs({ copy, ui, locale }: Props) {
  return <section id="capabilities" className="cinema-capability-proofs" aria-labelledby="cinema-capabilities-title">
    <div className="cinema-wrap cinema-capability-proof-index">
      <header className="cinema-workflow-heading"><h2 id="cinema-capabilities-title">{copy.title}</h2><p>{copy.intro}</p></header>
      <ul>{copy.items.map(item => <li key={item.id}><a href={`#capability-${item.id}`}>{item.label}<CinematicArrow /></a></li>)}</ul>
    </div>
    {copy.items.map(item => {
      const demo = item.demonstration;
      if (!demo) return null;
      const heading = `cinema-capability-${item.id}-title`;
      return <article id={`capability-${item.id}`} aria-labelledby={heading} key={item.id}
        className={`cinema-workflow-proof cinema-capability-proof cinema-capability-proof--${item.id}`}>
        <div className="cinema-wrap">
          <header className="cinema-workflow-heading"><p className="cinema-eyebrow">{item.label}</p><h2 id={heading}>{item.title}</h2></header>
          <p className="cinema-capability-proof-caption">{demo.caption}</p>
          <div className="cinema-capability-proof-media">
            <div className={`cinema-capability-proof-sources${demo.sources.length > 1 ? ' cinema-capability-proof-sources--multiple' : ''}`}>
              {demo.sources.map((source, index) => <ProofMedia key={source.src} asset={source}
                label={demo.sourceLabels[index]} ui={ui} locale={locale} />)}
            </div>
            <ProofMedia asset={demo.result} label={demo.resultLabel} ui={ui} locale={locale} />
          </div>
          <div className="cinema-capability-proof-footer">
            <div className="cinema-capability-proof-copy">
              <p>{item.body}</p><p className="cinema-workflow-note">{item.note}</p>
              {demo.textExampleLabel ? <a href="#top" className="cinema-source-link">{demo.textExampleLabel}<CinematicArrow /></a> : null}
            </div>
            <div className="cinema-capability-proof-actions">
              {item.actions.map((action, index) => <Link key={action.href} href={action.href} prefetch={false}
                className={index === 0 ? 'cinema-button' : 'cinema-source-link'} data-analytics-event="cta_click"
                data-analytics-cta-name="open_workspace" data-analytics-cta-location="model_workflow" data-analytics-target-family="workspace">
                {action.label}<CinematicArrow disc={index === 0} />
              </Link>)}
              <ModelCinematicVideoPrompt title={demo.resultLabel} prompt={demo.prompt} note={demo.caption}
                imageDetailsLabel={ui.sourcePrompt} ui={ui} />
            </div>
          </div>
        </div>
      </article>;
    })}
    <div className="cinema-wrap cinema-capability-proof-settings"><strong>{copy.controls.title}</strong><p>{copy.controls.body}</p></div>
  </section>;
}
