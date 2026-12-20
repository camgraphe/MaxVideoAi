import Image from 'next/image';
import { McpCutPlayer } from '../McpCutPlayer.client';
import { getCreationStoriesCopy } from '../creation-stories-copy';
import { ArrowUpRight, Play, RotateCcw } from 'lucide-react';
import type { GuideProps } from './copy';
import films from './film-sources.json';
export function McpEditing({ copy, locale }: GuideProps) {
  return (
    <>
      <section id="creative-examples" className="zone recut">
        <div className="pagewidth">
          <div className="recut-stage">
            <div className="recut-intro">
              <h2>
                {copy.cut.title}
                <em>{copy.cut.emphasis}</em>
              </h2>
              <p>{copy.cut.prompt}</p>
            </div>
            <McpCutPlayer
              locale={locale}
              guide={copy.cut.codex}
              inGuide={false}
              showcase
              copy={{
                ...getCreationStoriesCopy(locale),
                connect: copy.cut.read,
                make: copy.cut.recipe,
                choices: [copy.cut.long, copy.cut.short],
              }}
            />
            <div className="recut-media">
              <div className="recut-credits">{copy.cut.sources}</div>
              <div className="recut-clips">
                <a className="recut-clip" href="/video/wan-3-passing-lane" target="_blank" rel="noopener">
                  <Image
                    unoptimized
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    decoding="async"
                    src="/media/mcp/showcase/frame-0.jpg"
                    width="172"
                    height="98"
                  />
                  <div>
                    <strong>Wan 3</strong>
                    <span>{copy.cut.refsWan}</span>
                  </div>
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </a>
                <a className="recut-clip" href="/video/kling-4-0-above-the-bowl" target="_blank" rel="noopener">
                  <Image
                    unoptimized
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    decoding="async"
                    src="/media/mcp/showcase/frame-1.jpg"
                    width="172"
                    height="98"
                  />
                  <div>
                    <strong>Kling 4.0</strong>
                    <span>{copy.cut.refsKling}</span>
                  </div>
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </a>
                <a className="recut-clip" href="/video/magi-2-ink-escape" target="_blank" rel="noopener">
                  <Image
                    unoptimized
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    decoding="async"
                    src="/media/mcp/showcase/frame-2.jpg"
                    width="172"
                    height="98"
                  />
                  <div>
                    <strong>MAGI-2</strong>
                    <span>{copy.cut.refsMagi}</span>
                  </div>
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </a>
              </div>
            </div>
          </div>
          <article id="blender-codex" className="blender-demo" aria-labelledby="blender-title">
            <div className="comparison-caption">
              <h3 id="blender-title">
                {copy.blender.title}
                <em>{copy.blender.emphasis}</em>
              </h3>
              <div>
                <p>{copy.blender.intro}</p>
                <a className="textlink" href={copy.blender.codex} target="_blank" rel="noopener">
                  {copy.blender.connect}
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </a>
              </div>
            </div>
            <figure>
              <div className="comparison-player">
                <video
                  id="frame-comparison"
                  preload="none"
                  muted
                  playsInline
                  controls
                  aria-label={copy.blender.label}
                  data-poster="/media/mcp/showcase/fizz-pair-h.webp"
                  data-mobile-poster="/media/mcp/showcase/fizz-pair-v.webp"
                >
                  <source media="(max-width:680px)" src={films['fizz-pair-v']} type="video/mp4" />
                  <source src={films['fizz-pair-h']} type="video/mp4" />
                </video>
                <span className="frame-label">{copy.blender.before}</span>
                <span className="project-action">{copy.blender.after}</span>
              </div>
              <div className="comparison-timeline" hidden>
                <button type="button" className="comparison-play" aria-label={copy.blender.play}>
                  <Play aria-hidden="true" size={20} strokeWidth={1.65} fill="currentColor" />
                </button>
                <input
                  id="frame-scrubber"
                  type="range"
                  min={0}
                  max={71}
                  step={1}
                  defaultValue={36}
                  aria-label={copy.blender.scrub}
                />
                <output htmlFor="frame-scrubber">{copy.blender.frame}</output>
                <button
                  type="button"
                  className="comparison-reset"
                  title={copy.blender.reset}
                  aria-label={copy.blender.reset}
                >
                  <RotateCcw aria-hidden="true" size={20} strokeWidth={1.65} />
                </button>
              </div>
              <figcaption>
                <p>{copy.blender.example}</p>
                <div>
                  <a className="textlink" href={copy.blender.article} target="_blank" rel="noopener">
                    {copy.blender.guide}
                    <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                  </a>
                  <button type="button" className="prompt-copy" data-copy={copy.blender.prompt}>
                    <span>{copy.blender.copy}</span>
                  </button>
                </div>
              </figcaption>
            </figure>
          </article>
        </div>
      </section>
    </>
  );
}
