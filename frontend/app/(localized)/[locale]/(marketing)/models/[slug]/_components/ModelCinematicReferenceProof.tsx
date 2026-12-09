import Image from 'next/image';
import type { CinematicAsset, CinematicPresentation } from '../_lib/model-page-cinematic-data';
import { ModelCinematicAsset } from './ModelCinematicAsset';

export function ModelCinematicReferenceProof({ assets, labels, ui }: {
  assets: CinematicAsset[];
  labels: { title: string; captions: string[] };
  ui: CinematicPresentation['ui'];
}) {
  const result = assets[assets.length - 1];
  return <>
    <ModelCinematicAsset asset={result} ui={ui} />
    <div className="cinema-reference-proof">
      <h3>{labels.title}</h3>
      <ol>{assets.slice(0, -1).map((source, index) => <li key={source.id}>
        <figure>
          <a href={source.original.url} target="_blank" rel="noopener noreferrer" aria-label={`${ui.original} — ${source.title}`}>
            <Image src={source.display.url} width={source.display.width} height={source.display.height}
              alt={source.title} sizes="(min-width: 768px) 240px, 42vw" loading="lazy" />
          </a>
          <figcaption>{labels.captions[index]}</figcaption>
        </figure>
      </li>)}</ol>
    </div>
  </>;
}
