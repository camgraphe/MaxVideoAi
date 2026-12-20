import Image from 'next/image';
import { ArrowUpRight, Copy, Play } from 'lucide-react';
import { McpDirectoryInstallLink } from '../McpDirectoryInstallLink.client';
import type { GuideProps } from './copy';
export function McpIntro({ copy, locale, installHref }: GuideProps) {
  return (
    <>
      <section className="moviehero" id="start">
        <div className="herocopy">
          <h1>
            {copy.hub.title}
            <em>{copy.hub.emphasis}</em>
          </h1>
          <p>{copy.hub.about}</p>
          <div>
            <McpDirectoryInstallLink client="chatgpt" locale={locale} href={installHref} className="pale">
              {copy.hub.install}
              <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
            </McpDirectoryInstallLink>
            <button data-film="one" className="listen" title={copy.hub.filmHint}>
              <span>
                <Play aria-hidden="true" size={20} strokeWidth={1.65} fill="currentColor" />
              </span>
              {copy.hub.play}
              <time>0:42</time>
            </button>
            <button className="hero-prompt" type="button" data-prompt="">
              {copy.hub.prompt}
            </button>
          </div>
          <small className="heroPrice">
            <a href="#credits">{copy.hub.billing}</a>
          </small>
        </div>
        <div className="hero-demo">
          <div className="backdrop">
            <video
              id="backfilm"
              muted
              playsInline
              preload="none"
              poster="/media/mcp/showcase/still-whale.jpg"
              aria-hidden="true"
            ></video>
          </div>
          <div className="timeline">
            <div className="lineinfo">
              <button id="scriptLink">{copy.hub.script}</button>
              <button data-film="one" className="filmname">
                One Match. Five Worlds.
              </button>
            </div>
            <div className="filmstrip">
              <button data-cue="0" title={copy.hub.portrait} aria-label={copy.hub.portrait}>
                <Image
                  unoptimized
                  loading="lazy"
                  width="220"
                  height="100"
                  alt=""
                  aria-hidden="true"
                  src="/media/mcp/showcase/image-0.jpg"
                />
              </button>
              <button data-cue="4.35" title={copy.hub.eclipse} aria-label={copy.hub.eclipse}>
                <Image
                  unoptimized
                  loading="lazy"
                  width="220"
                  height="100"
                  alt=""
                  aria-hidden="true"
                  src="/media/mcp/showcase/image-1.jpg"
                />
              </button>
              <button data-cue="10.2" title={copy.hub.ink} aria-label={copy.hub.ink}>
                <Image
                  unoptimized
                  loading="lazy"
                  width="220"
                  height="100"
                  alt=""
                  aria-hidden="true"
                  src="/media/mcp/showcase/image-2.jpg"
                />
              </button>
              <button data-cue="16.3" title={copy.hub.whale} aria-label={copy.hub.whale}>
                <Image
                  unoptimized
                  loading="lazy"
                  width="220"
                  height="100"
                  alt=""
                  aria-hidden="true"
                  src="/media/mcp/showcase/image-3.jpg"
                />
              </button>
              <button data-cue="20.8" title={copy.hub.opera} aria-label={copy.hub.opera}>
                <Image
                  unoptimized
                  loading="lazy"
                  width="220"
                  height="100"
                  alt=""
                  aria-hidden="true"
                  src="/media/mcp/showcase/image-4.jpg"
                />
              </button>
              <button data-cue="31.7" title={copy.hub.galaxy} aria-label={copy.hub.galaxy}>
                <Image
                  unoptimized
                  loading="lazy"
                  width="220"
                  height="100"
                  alt=""
                  aria-hidden="true"
                  src="/media/mcp/showcase/image-5.jpg"
                />
              </button>
            </div>
            <div className="trackrow">
              <button id="toggle" aria-label={copy.hub.preview}>
                <Play aria-hidden="true" size={20} strokeWidth={1.65} fill="currentColor" />
              </button>
              <input
                id="seek"
                type="range"
                min={0}
                max={42}
                step={0.05}
                defaultValue={17.1}
                aria-label="One Match"
              />
              <time id="clock">0:17 / 0:42</time>
            </div>
          </div>
        </div>
      </section>
      <section id="integrations" className="zone" aria-labelledby="integrations-title">
        <div className="pagewidth">
          <div className="section-intro">
            <div>
              <h2 id="integrations-title">
                {copy.directory.title}
                <em>{copy.directory.emphasis}</em>
              </h2>
            </div>
          </div>
          <div className="client6grid" role="list">
            <div className="directory-link" role="listitem">
              <a className="plugin-client" data-client="chatgpt" href={copy.directory.chatgpt}>
                <Image
                  unoptimized
                  loading="lazy"
                  width="44"
                  height="44"
                  alt=""
                  aria-hidden="true"
                  src="/brand/partners/openai/openai-mark-light.svg"
                />
                <div>
                  <strong>ChatGPT</strong>
                  <span>{copy.directory.chatgptLabel}</span>
                </div>
                <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
              </a>
            </div>
            <div className="directory-link" role="listitem">
              <a
                className="plugin-client"
                data-client="codex"
                href={copy.directory.codex}
                target="_blank"
                rel="noopener"
              >
                <Image
                  unoptimized
                  loading="lazy"
                  width="44"
                  height="44"
                  alt=""
                  aria-hidden="true"
                  src="/media/mcp/guide-redesign/codex.png"
                />
                <div>
                  <strong>Codex</strong>
                  <span>{copy.directory.codexLabel}</span>
                </div>
                <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
              </a>
            </div>
            <div className="directory-link" role="listitem">
              <a
                className="plugin-client"
                data-client="claude"
                href={copy.directory.claude}
                target="_blank"
                rel="noopener"
              >
                <Image
                  unoptimized
                  loading="lazy"
                  width="44"
                  height="44"
                  alt=""
                  aria-hidden="true"
                  src="/brand/partners/anthropic/claude-mark-light.svg"
                />
                <div>
                  <strong>Claude</strong>
                  <span>{copy.directory.claudeLabel}</span>
                </div>
                <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
              </a>
            </div>
            <div className="directory-link" role="listitem">
              <a
                className="plugin-client"
                data-client="openclaw"
                href={copy.directory.openclaw}
                target="_blank"
                rel="noopener"
              >
                <Image
                  unoptimized
                  loading="lazy"
                  width="44"
                  height="44"
                  alt=""
                  aria-hidden="true"
                  src="/brand/partners/mcp/openclaw-mark.svg"
                />
                <div>
                  <strong>OpenClaw</strong>
                  <span>{copy.directory.openclawLabel}</span>
                </div>
                <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
              </a>
            </div>
            <div className="directory-link" role="listitem">
              <a
                className="plugin-client"
                data-client="n8n"
                href={copy.directory.n8n}
                target="_blank"
                rel="noopener"
              >
                <Image
                  unoptimized
                  loading="lazy"
                  width="44"
                  height="44"
                  alt=""
                  aria-hidden="true"
                  src="/brand/partners/mcp/n8n-mark.svg"
                />
                <div>
                  <strong>n8n</strong>
                  <span>{copy.directory.n8nLabel}</span>
                </div>
                <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
              </a>
            </div>
            <div className="directory-link" role="listitem">
              <a
                className="plugin-client"
                data-client="glama"
                href={copy.directory.glama}
                target="_blank"
                rel="noopener"
              >
                <Image
                  unoptimized
                  loading="lazy"
                  width="44"
                  height="44"
                  alt=""
                  aria-hidden="true"
                  src="/media/mcp/guide-redesign/glama.svg"
                />
                <div>
                  <strong>Glama</strong>
                  <span>{copy.directory.glamaLabel}</span>
                </div>
                <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
              </a>
            </div>
          </div>
          <div className="server-links" id="endpoint">
            <div className="endpoint-address">
              <a
                className="server-address"
                href={copy.directory.docsEndpoint}
                target="_blank"
                rel="noopener"
                aria-label={copy.directory.urlLabel}
              >
                {copy.directory.endpoint}
              </a>
              <div className="film-value">
                <code>https://api.maxvideoai.com/mcp</code>
                <button
                  type="button"
                  className="copy-address"
                  aria-label={copy.directory.copyUrl}
                  data-copy="https://api.maxvideoai.com/mcp"
                  data-done={copy.directory.success}
                >
                  <Copy aria-hidden="true" size={24} strokeWidth={1.65} />
                  <span>{copy.directory.copy}</span>
                </button>
              </div>
            </div>
            <a
              className="textlink directory-docs"
              href={copy.directory.docs}
              target="_blank"
              rel="noopener"
              aria-label={copy.directory.docsHint}
            >
              <span className="docs-desktop">{copy.directory.docsTitle}</span>
              <span className="docs-mobile">{copy.directory.mobileDocs}</span>
              <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
            </a>
          </div>
        </div>
      </section>
      <nav className="localnav" aria-label="MaxVideoAI MCP">
        <div className="pagewidth">
          <a className="wordmark" href="#start">
            MaxVideoAI{' '}
            <span>
              <em>MCP</em>
            </span>
          </a>
          <div className="jumplinks">
            <a href="#integrations">{copy.hubNav.connect}</a>
            <a href="#tools">{copy.hubNav.tools}</a>
            <a href="#models">{copy.hubNav.models}</a>
            <a href="#creative-examples">{copy.hubNav.edit}</a>
            <a href="#credits">{copy.hubNav.credits}</a>
            <a href="#faq">FAQ</a>
          </div>
          <a className="install" href={copy.hubNav.guide}>
            {copy.hubNav.guideLabel}
            <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
          </a>
        </div>
      </nav>
    </>
  );
}
