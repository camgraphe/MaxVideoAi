import Image from 'next/image';
import type { CSSProperties } from 'react';
import type { CapabilityVisual } from '../_lib/model-page-capabilities';
import type { CinematicPresentation } from '../_lib/model-page-cinematic-data';
import { ModelCinematicCapabilityReveal } from './ModelCinematicCapabilityProof.client';
import { ModelCinematicFilm } from './ModelCinematicFilm.client';
import { ModelCinematicKeyframeBoard } from './ModelCinematicKeyframeBoard.client';
import { CinematicArrow } from './ModelCinematicMarks';

type Props = { id: string; label: string; visual: CapabilityVisual; ui?: CinematicPresentation['ui'] };

function CapabilityMedia({ label, visual, ui }: Omit<Props, 'id'>) {
  const { images, labels, illustration } = visual;
  const alt = (index: number) => illustration?.frames[index]?.alt ?? labels[index];
  const stillSize = visual.stillSize ?? (visual.video && visual.resultLabel && visual.poster
    ? { width: 480, height: 270 } : { width: 840, height: 462 });
  const still = (index: number, sizes: string) => <figure key={images[index]}>
    <Image src={images[index]} alt={alt(index)} width={stillSize.width} height={stillSize.height}
      loading="lazy" sizes={sizes} />
    <figcaption>{labels[index]}</figcaption>
  </figure>;

  if (visual.reveal) {
    return <ModelCinematicCapabilityReveal {...visual.reveal} labels={[labels[0], labels[1]]}
      alts={[alt(0), alt(1)]} compare={ui?.compare ?? label} />;
  }
  if (visual.storyboard && visual.seconds) {
    return <ModelCinematicKeyframeBoard {...visual.storyboard} images={images} seconds={visual.seconds} labels={labels} />;
  }
  if (visual.video && ui) {
    if (visual.resultLabel && visual.poster) {
      return <div className="cinema-mode-comparison">
        <div className="cinema-mode-inputs">{images.map((_, index) => still(index, '(min-width: 768px) 130px, 25vw'))}</div>
        <figure className="cinema-mode-output" style={{ '--film-aspect': `${visual.width} / ${visual.height}` } as CSSProperties}>
          <ModelCinematicFilm video={visual.video} poster={visual.poster} title={visual.resultLabel} ui={ui} mask="frame" />
          <figcaption>{visual.resultLabel}</figcaption>
        </figure>
      </div>;
    }
    return <ModelCinematicFilm video={visual.video} poster={images[0]} title={labels[0]} ui={ui} mask="frame" />;
  }
  if (illustration?.layout === 'references') {
    return <div className="cinema-mode-comparison cinema-mode-comparison--illustrated">
      <div className="cinema-mode-inputs">{[0, 1].map(index => still(index, '(min-width: 768px) 150px, 42vw'))}</div>
      <div className="cinema-mode-output">{still(2, '(min-width: 768px) 32vw, 88vw')}</div>
    </div>;
  }
  const sequence = illustration?.layout === 'sequence';
  const stack = sequence && stillSize.width > stillSize.height;
  const sizes = stack ? '(max-width: 639px) 90vw, (min-width: 800px) 22vw, 42vw'
    : images.length > 1 ? '(min-width: 800px) 22vw, 42vw' : '(min-width: 800px) 44vw, 88vw';
  return <div className="cinema-mode-stills" data-sequence={sequence ? (stack ? 'landscape' : 'portrait') : undefined}>
    {images.map((_, index) => still(index, sizes))}
  </div>;
}

export function ModelCinematicCapabilityVisual({ id, label, visual, ui }: Props) {
  return <figure className={`cinema-mode-visual cinema-mode-visual--${id}`}
    data-media-kind={visual.illustration ? 'illustration' : undefined}>
    <CapabilityMedia label={label} visual={visual} ui={ui} />
    <figcaption>{visual.caption}
      {visual.illustration ? <small className="cinema-mode-visual-credit">{visual.illustration.credit}</small> : null}
      {visual.storyboard ? <a className="cinema-source-link" href="#model-workflow">{visual.storyboard.workflowLink}<CinematicArrow direction="down" /></a> : null}
      {visual.filmLinkLabel ? <a className="cinema-source-link" href="#proof-create">{visual.filmLinkLabel}<CinematicArrow /></a> : null}
    </figcaption>
  </figure>;
}
