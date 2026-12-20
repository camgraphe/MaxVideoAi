import { ModelResources } from './ModelResources';
import Image from 'next/image';
import { Play, Image as ImageIcon, AudioLines, StepForward, Video, Layers } from 'lucide-react';
import type { GuideProps } from './copy';
export function McpModels({ copy, locale }: GuideProps) {
  return (
    <>
      <section id="models" className="zone">
        <div className="pagewidth duo">
          <div className="catalog-intro">
            <h2>
              {copy.models.title}
              <br />
              {copy.models.prep}
              <em>{copy.models.emphasis}</em>
            </h2>
            <p>
              <ModelResources wording={copy.models.intro} locale={locale} />
            </p>
          </div>
          <figure className="model-screen">
            <div className="scratch" id="model-compare">
              <Image
                sizes="(max-width: 740px) 92vw, 54vw"
                loading="lazy"
                decoding="async"
                width="1192"
                height="720"
                src="/media/mcp/showcase/garden-magi.jpg"
                alt={copy.models.magi}
              />
              <Image
                sizes="(max-width: 740px) 92vw, 54vw"
                loading="lazy"
                decoding="async"
                width="1192"
                height="720"
                src="/media/mcp/showcase/vault-happywan.jpg"
                alt={copy.models.happywan}
              />
              <b className="left-label">HappyWan</b>
              <b className="right-label">MAGI-2</b>
              <span aria-hidden="true" className="cutline">
                <StepForward aria-hidden="true" size={24} strokeWidth={1.65} />
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                defaultValue={50}
                id="choose-model"
                aria-label={copy.models.compare}
              />
            </div>
            <figcaption>
              <button data-film="gala" aria-label={copy.models.watch}>
                <span>
                  <Play aria-hidden="true" size={24} strokeWidth={1.65} fill="currentColor" />
                </span>
                Same Frame <time dateTime="PT1M23S">1:23</time>
              </button>
              <a className="method" href={copy.models.comparison} target="_blank" rel="noopener">
                {copy.models.how}
              </a>
            </figcaption>
          </figure>
          <div className="catalog">
            <dl className="catalog-list">
              <div>
                <dt>
                  <Video aria-hidden="true" size={24} strokeWidth={1.65} />
                  <span>{copy.models.video}</span>
                </dt>
                <dd>
                  <a href={copy.models.happywanLink} target="_blank" rel="noopener">
                    HappyWan
                  </a>
                  ,{' '}
                  <a href={copy.models.seedanceLink} target="_blank" rel="noopener">
                    Seedance 2.6
                  </a>
                  ,{' '}
                  <a href={copy.models.klingLink} target="_blank" rel="noopener">
                    Kling 4.0
                  </a>
                  <span className="catalog-tail" aria-hidden="true">
                    …
                  </span>
                </dd>
              </div>
              <div>
                <dt>
                  <ImageIcon aria-hidden="true" size={24} strokeWidth={1.65} />
                  <span>{copy.models.images}</span>
                </dt>
                <dd>
                  <a href={copy.models.gptLink} target="_blank" rel="noopener">
                    GPT Image 2.6 Flare
                  </a>
                  ,{' '}
                  <a href={copy.models.bananaLink} target="_blank" rel="noopener">
                    Nano Banana 3
                  </a>
                  <span className="catalog-tail" aria-hidden="true">
                    …
                  </span>
                </dd>
              </div>
              <div>
                <dt>
                  <AudioLines aria-hidden="true" size={24} strokeWidth={1.65} />
                  <span>Audio</span>
                </dt>
                <dd>
                  Eleven v4, Lyria 3, SFX v3
                  <span className="catalog-tail" aria-hidden="true">
                    …
                  </span>
                </dd>
              </div>
              <div>
                <dt>
                  <Layers aria-hidden="true" size={24} strokeWidth={1.65} />
                  <span>{copy.models.effects}</span>
                </dt>
                <dd>
                  {copy.models.examples}
                  <span className="catalog-tail" aria-hidden="true">
                    …
                  </span>
                </dd>
              </div>
            </dl>
            <div className="catalog-cts">
              <a className="install allmodels" href={copy.models.models} target="_blank" rel="noopener">
                {copy.models.allModels}
              </a>
              <a className="guidebutton moretools" href={copy.models.tools} target="_blank" rel="noopener">
                {copy.models.allTools}
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
