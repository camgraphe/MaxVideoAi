import Image from 'next/image';
import type { CinematicCapabilities } from '../_lib/model-page-capabilities';
import type { CapabilityDemoAsset } from '../_lib/model-page-capability-demo-media';
import type { CinematicPresentation } from '../_lib/model-page-cinematic-data';
import { ModelCinematicFilm } from './ModelCinematicFilm.client';
import { ModelCinematicMotionPair } from './ModelCinematicMotionPair.client';
import { ModelCinematicCapabilityExtension } from './ModelCinematicCapabilityProof.client';

type Props = {
  demo: NonNullable<CinematicCapabilities['items'][number]['demonstration']>;
  mode: string;
  ui: CinematicPresentation['ui'];
  locale: CinematicPresentation['locale'];
};

const unoptimizedMedia = (url: string) => url.startsWith('/api/preview-media/') || url.startsWith('/.local/');
type Video = Extract<CapabilityDemoAsset, { kind: 'video' }>;
const clip = (video: Video) => ({ ...video, unoptimizedPoster: unoptimizedMedia(video.poster) });
const still = (video: Video) => ({
  url: video.poster,
  width: video.width,
  height: video.height,
  unoptimized: unoptimizedMedia(video.poster),
  filmstrip: video.filmstrip?.map(frame => ({ ...frame, unoptimized: unoptimizedMedia(frame.url) })),
});

function ProofMedia({ asset, label, ui, locale, result = false }: { asset: CapabilityDemoAsset; label: string; result?: boolean } & Pick<Props, 'ui' | 'locale'>) {
  const unoptimizedSource = unoptimizedMedia(asset.src);
  const duration = 'durationSeconds' in asset
    ? new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(asset.durationSeconds) + ' s'
    : null;
  return <figure className="cinema-mode-demo-asset">
    {asset.kind === 'image' ? <div className="cinema-mode-demo-still"><Image src={asset.src} alt={label} width={asset.width} height={asset.height}
      sizes="(min-width: 900px) 25vw, 46vw" loading="lazy" unoptimized={unoptimizedSource} /></div>
      : asset.kind === 'audio' ? <audio controls preload="none" aria-label={label} src={asset.src} />
        : <div className={result ? 'cinema-capability-result' : undefined}>
          <ModelCinematicFilm video={asset.src} poster={asset.poster} title={label} mask="frame" ui={ui}
            unoptimizedPoster={unoptimizedMedia(asset.poster)} hasAudio={asset.audio} />
        </div>}
    <figcaption><span>{label}</span>{duration ? <small>{duration}{asset.kind === 'video'
      ? ` · ${asset.displayFormat ?? asset.height + 'p'}`
      : ''}</small> : null}</figcaption>
  </figure>;
}

/** The visual slot of a mode, with the real input media and its rendered result. */
export function ModelCinematicCapabilityDemo({ mode, demo, ui, locale }: Props) {
  const [source] = demo.sources;
  const result = demo.result;
  const sourceLabel = demo.sourceLabels[0];
  const resultMedia = <ProofMedia asset={result} label={demo.resultLabel} ui={ui} locale={locale} result />;
  return <figure className="cinema-capability-proof cinema-mode-demo">
    {mode === 'modify' && source?.kind === 'video'
      ? <ModelCinematicMotionPair source={clip(source)} result={clip(result)} layout="reveal" naturalAspect
        ui={ui} sourceLabel={sourceLabel} resultLabel={demo.resultLabel} />
      : demo.continuation && source?.kind === 'video'
        ? <ModelCinematicCapabilityExtension source={still(source)} result={still(result)}
          labels={[sourceLabel, demo.resultLabel]} {...demo.continuation} renderPreview={extended => {
            const active = extended ? result : source;
            return <ModelCinematicFilm key={active.src} video={active.src} poster={active.poster}
              title={extended ? demo.resultLabel : sourceLabel} mask="frame" ui={ui}
              unoptimizedPoster={unoptimizedMedia(active.poster)} hasAudio={active.audio} />;
          }} />
        : source ? <div className="cinema-capability-reference-scene">
          <div className="cinema-capability-references cinema-mode-demo-references">
            {demo.sources.map((asset, index) => <ProofMedia key={asset.src} asset={asset} label={demo.sourceLabels[index]} ui={ui} locale={locale} />)}
          </div>
          {resultMedia}
        </div> : resultMedia}
    <figcaption>{demo.caption}</figcaption>
  </figure>;
}
