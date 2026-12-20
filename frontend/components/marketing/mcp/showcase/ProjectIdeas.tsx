import { ModelResources } from './ModelResources';
import Image from 'next/image';
import { posterFor, sourceFor, Tracks } from './media';
import { ArrowUpRight, Copy, Play } from 'lucide-react';
import type { GuideProps } from './copy';
export function ProjectIdeas({ copy, locale }: GuideProps) {
  return (
    <>
      <section id="first-video" className="zone start-links mcp-integration-workflow">
        {copy.ideas.cases.map((item) => (
          <span key={item.slug} id={item.slug} className="prompt-anchor" aria-hidden="true" />
        ))}
        <div className="pagewidth">
          <div className="section-intro">
            <div>
              <h2>
                {copy.ideas.title}
                <em>{copy.ideas.emphasis}</em>
              </h2>
              <p>{copy.ideas.intro}</p>
            </div>
            <button data-proof="chat" className="textlink" id="real-result">
              {copy.ideas.proof}
              <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
            </button>
          </div>
          <div id="reel-title" className="prompt-choices" role="tablist" aria-label={copy.ideas.label}>
            {copy.ideas.cases.map((item, index) => (
              <button
                type="button"
                key={item.slug}
                id={'kind-' + item.key}
                data-choose={item.key}
                data-path={item.slug}
                role="tab"
                aria-controls={'brief-' + item.key}
                aria-selected={index === 0}
                tabIndex={index === 0 ? 0 : -1}
              >
                {item.tab}
              </button>
            ))}
          </div>
          <div className="promptroom">
            {copy.ideas.cases.map((item, index) => (
              <div
                className="briefpanel"
                key={item.slug}
                id={'brief-' + item.key}
                role="tabpanel"
                aria-labelledby={'kind-' + item.key}
                data-path={item.slug}
                inert={index !== 0}
                aria-hidden={index === 0 ? undefined : true}
              >
                <div className="example-prompt">
                  <h3>{item.title}</h3>
                  <blockquote>{item.prompt}</blockquote>
                  <button type="button" className="prompt-copy" data-copy={item.prompt}>
                    <Copy size={24} aria-hidden="true" />
                    <span>{copy.plugin.copy}</span>
                  </button>
                  <p>
                    {item.note}{' '}
                    <a className="project-guide" href={item.href}>
                      {item.more}
                    </a>
                  </p>
                </div>
                <button
                  type="button"
                  className="play-poster"
                  data-film={item.keyFilm}
                  data-time="0"
                  aria-haspopup="dialog"
                >
                  <span className="posterPic">
                    <Image
                      sizes="(max-width: 740px) 92vw, 54vw"
                      loading="lazy"
                      decoding="async"
                      width="1120"
                      height="630"
                      alt=""
                      aria-hidden="true"
                      src={posterFor(item.keyFilm === 'rose-vertical' ? 'rose' : item.keyFilm)}
                    />
                    {item.keyFilm === 'rose-vertical' ? (
                      <Image
                        sizes="(max-width: 740px) 92vw, 54vw"
                        className="vertical-project"
                        width="720"
                        height="1280"
                        loading="lazy"
                        src={posterFor(item.keyFilm)}
                        alt=""
                        aria-hidden="true"
                      />
                    ) : null}
                    <i>
                      <Play size={24} fill="currentColor" aria-hidden="true" />
                    </i>
                  </span>
                  <strong>
                    {item.watch} <ArrowUpRight size={20} aria-hidden="true" />
                  </strong>
                </button>
                <noscript>
                  <figure className="basic-player">
                    <video
                      aria-label={item.watch}
                      controls
                      playsInline
                      preload="none"
                      poster={posterFor(item.keyFilm)}
                      src={sourceFor(item.keyFilm)}
                    >
                      <Tracks id={item.keyFilm} locale={locale} />
                    </video>
                    <figcaption>{item.watch}</figcaption>
                  </figure>
                </noscript>
              </div>
            ))}
          </div>
          <div className="pair-acts plugin-links">
            <small>
              <ModelResources wording={copy.more.advice} locale={locale} />
            </small>
            <a className="textlink" href={copy.more.tools}>
              {copy.more.toolsLabel}
              <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
            </a>
            <a className="textlink" href={copy.more.models}>
              {copy.more.modelsLabel}
              <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
