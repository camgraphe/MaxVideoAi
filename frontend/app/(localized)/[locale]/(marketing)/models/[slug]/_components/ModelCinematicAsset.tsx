import Image from 'next/image';
import { Link } from '@/i18n/navigation';
import type { ReactNode } from 'react';
import { CinematicArrow } from './ModelCinematicMarks';
import type { CinematicAsset, CinematicPresentation } from '../_lib/model-page-cinematic-data';
import { isCinematicPreviewMediaUrl } from '../_lib/model-page-cinematic-editorial-review';
import { ModelCinematicPrompt } from './ModelCinematicPrompt.client';
export { ModelCinematicPrompt } from './ModelCinematicPrompt.client';
import { ModelCinematicZoom } from './ModelCinematicZoom.client';
import { ModelCinematicShotPlan } from './ModelCinematicShotPlan.client';
import { ModelCinematicFilm } from './ModelCinematicFilm.client';
import { ModelCinematicVideoPrompt } from './ModelCinematicVideoPrompt.client';

export function ModelCinematicProofPrompt({ asset, ui, triggerLabel, renderLabel = ui.original }: {
  asset: CinematicAsset; ui: CinematicPresentation['ui']; triggerLabel?: string; renderLabel?: string;
}) {
  const { watchHref, originalVideoHref } = asset;
  return <ModelCinematicVideoPrompt title={asset.title} prompt={asset.prompt} note={asset.metadataLabel}
    imageDetailsLabel={ui.sourcePrompt} promptLanguage={asset.promptLanguage} ui={ui}
    triggerLabel={triggerLabel} creation={asset.videoCreation}
    details={watchHref ? <Link href={watchHref} prefetch={false} className="cinema-source-link">{renderLabel}<CinematicArrow /></Link>
      : originalVideoHref ? <a href={originalVideoHref} className="cinema-source-link" target="_blank" rel="noopener noreferrer">{renderLabel}<CinematicArrow direction="external" /></a> : undefined} />;
}

export function ModelCinematicAsset({ asset, ui, plan, compact = false, inspect = false, details, sizes, heading: Heading = 'h4' }: {
  asset: CinematicAsset; ui: CinematicPresentation['ui']; plan?: { motion: string; sound: string }; compact?: boolean; inspect?: boolean;
  details?: ReactNode; sizes?: string; heading?: 'h3' | 'h4';
}) {
  const protectedImage = isCinematicPreviewMediaUrl(asset.display.url);
  const prompt = asset.editorialReview || (asset.video && asset.videoCreation)
    ? asset.prompt && <ModelCinematicProofPrompt asset={asset} ui={ui} />
    : <ModelCinematicPrompt asset={asset} ui={ui} />;
  return <figure className={`cinema-asset${compact ? ' cinema-asset--compact' : ''}`}>
    {asset.video ? <ModelCinematicFilm video={asset.video.src} poster={asset.video.poster} title={asset.title} ui={ui} mask="frame"
      chapters={asset.chapters} unoptimizedPoster={isCinematicPreviewMediaUrl(asset.video.poster) || asset.video.poster.startsWith('/.local/')}
      hasAudio={asset.editorialReview ? asset.video.audio : undefined} />
      : inspect && !protectedImage ? <ModelCinematicZoom asset={asset} ui={ui} /> : <a className="cinema-asset-image" href={asset.original.url} target="_blank" rel="noopener noreferrer" aria-label={`${ui.original} — ${asset.title}`}>
      <Image src={asset.display.url} width={asset.display.width} height={asset.display.height} alt={asset.title}
        sizes={sizes ?? (compact ? '(min-width: 768px) 42vw, 90vw' : '(min-width: 1440px) 1280px, 90vw')} loading="lazy" unoptimized={protectedImage} />
      <span aria-hidden="true"><CinematicArrow direction="external" /></span>
    </a>}
    <figcaption><Heading>{asset.watchHref ? <Link href={asset.watchHref} prefetch={false} className="cinema-watch-title">{asset.title}<CinematicArrow /></Link> : asset.title}</Heading>{asset.metadataLabel ? <p>{asset.metadataLabel}</p> : null}</figcaption>
    {details ?? <>
      {plan ? <ModelCinematicShotPlan plan={plan} ui={ui} /> : null}
      {prompt}
    </>}
  </figure>;
}
