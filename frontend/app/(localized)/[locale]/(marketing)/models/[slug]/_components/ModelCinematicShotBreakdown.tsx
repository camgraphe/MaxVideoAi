import Image from 'next/image';
import type { ModelCinematicExamplesContent } from '../_lib/model-page-cinematic-content';
import { isCinematicPreviewMediaUrl } from '../_lib/model-page-cinematic-editorial-review';
import type { CinematicShotStill } from '../_lib/model-page-cinematic-media';

type Breakdown = NonNullable<ModelCinematicExamplesContent['createBreakdown']>;

export function ModelCinematicShotBreakdown({ copy, frames }: {
  copy: Breakdown;
  frames: readonly CinematicShotStill[];
}) {
  return <section id="shot-breakdown" className="cinema-shot-breakdown" aria-labelledby="cinema-shot-breakdown-title">
    <h3 id="cinema-shot-breakdown-title">{copy.title}</h3>
    <p>{copy.caption}</p>
    <ol tabIndex={0} aria-labelledby="cinema-shot-breakdown-title">{copy.shots.map((shot, index) => {
      const frame = frames[index];
      return <li key={shot.id}><figure>
        <Image src={frame.url} width={frame.width} height={frame.height} alt="" aria-hidden="true"
          sizes="(min-width: 1200px) 18vw, 176px" loading="lazy" unoptimized={isCinematicPreviewMediaUrl(frame.url)} />
        <figcaption><strong>{shot.title}</strong><span>{shot.detail}</span></figcaption>
      </figure></li>;
    })}</ol>
  </section>;
}
