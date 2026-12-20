import Image from 'next/image';
import { posterFor } from './media';
import { ArrowUpRight, Play, FileText } from 'lucide-react';
import type { GuideProps } from './copy';
export function PluginCampaign({ copy }: GuideProps) {
  return (
    <>
      <section id="examples" className="zone">
        <div className="pagewidth">
          <div className="social-films" id="social-ads">
            <div className="advert">
              <h2>
                {copy.reel.title}
                <em>{copy.reel.emphasis}</em>
              </h2>
              <p className="kredit">{copy.reel.intro}</p>
              <div className="how-to">
                <h3>{copy.reel.how}</h3>
                <p>{copy.reel.steps}</p>
              </div>
              <div className="directory-tools">
                <button className="reel-format" type="button" data-advert="rose" aria-haspopup="dialog">
                  {copy.reel.plan}
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </button>
              </div>
            </div>
            <div className="example-pair" role="group" aria-label={copy.reel.format}>
              <div className="film-scene">
                <button
                  className="example-frame reel-landscape"
                  type="button"
                  data-film="rose"
                  aria-haspopup="dialog"
                  aria-label={copy.reel.horizontal}
                >
                  <span className="posterPic">
                    <Image
                      sizes="(max-width: 740px) 92vw, 32vw"
                      loading="lazy"
                      decoding="async"
                      src="/media/mcp/showcase/print-rose.jpg"
                      width="752"
                      height="423"
                      alt=""
                      aria-hidden="true"
                    />
                    <i>
                      <Play aria-hidden="true" size={24} strokeWidth={1.65} fill="currentColor" />
                    </i>
                  </span>
                  <span className="aspect-picker">16:9</span>
                </button>
                <div className="example-about">
                  <h3>Let Them Hear It</h3>
                  <p>{copy.reel.story}</p>
                </div>
              </div>
              <button
                className="example-frame reel-portrait"
                type="button"
                data-film="rose-vertical"
                aria-haspopup="dialog"
                aria-label={copy.reel.vertical}
              >
                <span className="posterPic">
                  <Image
                    sizes="(max-width: 740px) 92vw, 32vw"
                    loading="lazy"
                    decoding="async"
                    src="/media/mcp/showcase/rose-portrait.jpg"
                    width="720"
                    height="1280"
                    alt=""
                    aria-hidden="true"
                  />
                  <i>
                    <Play aria-hidden="true" size={24} strokeWidth={1.65} fill="currentColor" />
                  </i>
                </span>
                <span className="aspect-picker">Reel · 9:16</span>
              </button>
            </div>
          </div>
          <div className="social-intro" id="short-film">
            <h3 className="all-guides">{copy.short.title}</h3>
            <p>
              {copy.short.context}
              <em>Please</em>
              {copy.short.example}
            </p>
          </div>
          <div className="film-grid">
            {copy.ads.map((film) => (
              <article key={film.id}>
                <button className="play-poster" data-film={film.id} title={film.title} aria-label={film.label}>
                  <span className="posterPic">
                    <Image
                      sizes="(max-width: 740px) 92vw, 32vw"
                      loading="lazy"
                      decoding="async"
                      width="752"
                      height="423"
                      alt=""
                      aria-hidden="true"
                      src={posterFor(film.id)}
                    />
                    <i>
                      <Play aria-hidden="true" size={24} fill="currentColor" />
                    </i>
                    <time>{film.duration}</time>
                  </span>
                  <strong>{film.title}</strong>
                  <span className="subject">{film.subject}</span>
                </button>
                <p>
                  {film.count} <span>·</span> {film.price}
                </p>
              </article>
            ))}
          </div>
          <p className="fineprint">{copy.takes.note}</p>
        </div>
      </section>
      <section id="case-study" className="zone">
        <div className="pagewidth">
          <article id="fizz">
            <div className="journal">
              <button className="play-poster" data-film="fizz" aria-label={copy.fizz.label}>
                <span className="posterPic">
                  <Image
                    sizes="(max-width: 740px) 92vw, 54vw"
                    src="/media/mcp/showcase/print-fizz.jpg"
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    width="1120"
                    height="630"
                  />
                  <i>
                    <Play aria-hidden="true" size={24} strokeWidth={1.65} fill="currentColor" />
                  </i>
                  <span>{copy.fizz.play}</span>
                </span>
              </button>
              <div className="credits-line" role="group" aria-label={copy.fizz.chapterLabel}>
                <button data-film="fizz" data-time="13.58" aria-label={copy.fizz.scriptsAlt}>
                  <span>
                    <Image
                      unoptimized
                      loading="lazy"
                      decoding="async"
                      width="392"
                      height="220"
                      src="/media/mcp/showcase/craft-chatgpt.jpg"
                      alt=""
                      aria-hidden="true"
                    />
                    <time>0:13</time>
                  </span>
                  <strong>ChatGPT</strong>
                  <small>{copy.fizz.scripts}</small>
                </button>
                <button data-film="fizz" data-time="35.6" aria-label={copy.fizz.guideAlt}>
                  <span>
                    <Image
                      unoptimized
                      loading="lazy"
                      decoding="async"
                      width="392"
                      height="220"
                      src="/media/mcp/showcase/craft-blender.jpg"
                      alt=""
                      aria-hidden="true"
                    />
                    <time>0:35</time>
                  </span>
                  <strong>Blender</strong>
                  <small>{copy.fizz.guide}</small>
                </button>
                <button data-film="fizz" data-time="89.79" aria-label={copy.fizz.renderAlt}>
                  <span>
                    <Image
                      unoptimized
                      loading="lazy"
                      decoding="async"
                      width="392"
                      height="220"
                      src="/media/mcp/showcase/craft-max.jpg"
                      alt=""
                      aria-hidden="true"
                    />
                    <time>1:29</time>
                  </span>
                  <strong>MaxVideoAI</strong>
                  <small>{copy.fizz.render}</small>
                </button>
                <button data-film="fizz" data-time="101.08" aria-label={copy.fizz.effectsAlt}>
                  <span>
                    <Image
                      unoptimized
                      loading="lazy"
                      decoding="async"
                      width="392"
                      height="220"
                      src="/media/mcp/showcase/craft-ae.jpg"
                      alt=""
                      aria-hidden="true"
                    />
                    <time>1:41</time>
                  </span>
                  <strong>After Effects</strong>
                  <small>{copy.fizz.effects}</small>
                </button>
              </div>
            </div>
            <div className="fizzcopy">
              <h3>{copy.fizz.title}</h3>
              <p>
                {copy.fizz.intro}
                <strong>{copy.fizz.plugin}</strong>
                {copy.fizz.use}
              </p>
              <dl className="stats">
                <div>
                  <dt>{copy.fizz.duration}</dt>
                  <dd>2:08</dd>
                </div>
                <div>
                  <dt>{copy.fizz.number}</dt>
                  <dd>14</dd>
                </div>
                <div>
                  <dt>{copy.fizz.price}</dt>
                  <dd>{copy.fizz.amount}</dd>
                </div>
              </dl>
              <p className="split">{copy.fizz.details}</p>
              <a className="guidebutton read-fizz" href={copy.fizz.article} target="_blank" rel="noopener">
                <FileText aria-hidden="true" size={20} strokeWidth={1.65} />
                {copy.fizz.read}
              </a>
              <div className="more-case-study">
                <a className="textlink" href={copy.fizz.comparison}>
                  {copy.fizz.compare}
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </a>
              </div>
            </div>
          </article>
        </div>
      </section>
    </>
  );
}
