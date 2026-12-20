import Image from 'next/image';
import { ArrowUpRight } from 'lucide-react';
import { McpDirectoryInstallLink } from '../McpDirectoryInstallLink.client';
import type { GuideProps } from './copy';
export function McpQuestions({ copy, locale, installHref }: GuideProps) {
  return (
    <>
      <section id="faq" className="zone">
        <div className="pagewidth">
          <div className="mcp-faq">
            <div>
              <h2>
                {copy.faq.title}
                <em>{copy.faq.emphasis}</em>
              </h2>
              <div className="project-tips">
                <h3>{copy.faq.introQ}</h3>
                <p>{copy.faq.introA}</p>
              </div>
              <div className="resources">
                <a
                  className="textlink"
                  href="https://github.com/camgraphe/maxvideoai-plugin"
                  target="_blank"
                  rel="noopener"
                >
                  {copy.faq.code}
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </a>
                <a className="textlink" href={copy.faq.url} target="_blank" rel="noopener">
                  {copy.faq.endpoint}
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </a>
                <a className="textlink" href={copy.faq.docs} target="_blank" rel="noopener">
                  {copy.faq.docsTitle}
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </a>
                <a className="textlink" href={copy.faq.contact} target="_blank" rel="noopener">
                  {copy.faq.contactLabel}
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </a>
              </div>
            </div>
            <div className="faq-items">
              <details name="mcp-faq" data-faq-item="true" id="ask-0">
                <summary data-read="ask-0" aria-haspopup="dialog">
                  <span>{copy.faq.useQ}</span>
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </summary>
                <div className="guide-aside">
                  <p>
                    {copy.faq.useA}
                    <a className="proof-receipt" href="#real-result" aria-label={copy.faq.proof}>
                      {copy.faq.reply}
                    </a>
                    {copy.faq.varies}
                  </p>
                  <p>{copy.faq.plugin}</p>
                  <p>{copy.faq.limits}</p>
                </div>
              </details>
              <details name="mcp-faq" data-faq-item="true" id="ask-endpoint">
                <summary data-read="ask-endpoint" aria-haspopup="dialog" aria-controls="ask-endpoint">
                  <span>{copy.faq.urlQ}</span>
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </summary>
                <div className="guide-aside">
                  <p>{copy.faq.urlA}</p>
                  <p>
                    <a className="textlink" href={copy.faq.url} target="_blank" rel="noopener">
                      {copy.faq.docsTitle}
                      <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                    </a>
                  </p>
                </div>
              </details>
              <details name="mcp-faq" data-faq-item="true" id="ask-1">
                <summary data-read="ask-1" aria-haspopup="dialog">
                  <span>{copy.faq.installQ}</span>
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </summary>
                <div className="guide-aside">
                  <p>
                    {copy.faq.installA}
                    <McpDirectoryInstallLink client="chatgpt" locale={locale} href={installHref}>
                      {copy.faq.install}
                    </McpDirectoryInstallLink>
                  </p>
                  <p>
                    <a className="textlink" href={copy.faq.chatgpt}>
                      {copy.faq.chatLabel}
                      <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                    </a>{' '}
                    <a className="textlink" href={copy.faq.codex} target="_blank" rel="noopener">
                      {copy.faq.codexLabel}
                      <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                    </a>
                  </p>
                </div>
              </details>
              <details name="mcp-faq" data-faq-item="true" id="ask-2">
                <summary data-read="ask-2" aria-haspopup="dialog">
                  <span>{copy.faq.automateQ}</span>
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </summary>
                <div className="guide-aside">
                  <p>
                    {copy.faq.automateA}
                    <a
                      href="https://n8n.io/workflows/19591-turn-creative-briefs-into-approved-maxvideoai-generations-with-human-review/"
                      target="_blank"
                      rel="noopener"
                    >
                      {copy.faq.n8n}
                    </a>
                  </p>
                </div>
              </details>
              <details name="mcp-faq" data-faq-item="true" id="ask-3">
                <summary data-read="ask-3" aria-haspopup="dialog">
                  <span>{copy.faq.audioQ}</span>
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </summary>
                <div className="guide-aside">
                  <p>{copy.faq.audioA}</p>
                </div>
              </details>
              <details name="mcp-faq" data-faq-item="true" id="ask-4">
                <summary data-read="ask-4" aria-haspopup="dialog">
                  <span>{copy.faq.refQ}</span>
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </summary>
                <div className="guide-aside">
                  <p>{copy.faq.refA}</p>
                </div>
              </details>
              <details name="mcp-faq" data-faq-item="true" id="ask-blender">
                <summary data-read="ask-blender" aria-haspopup="dialog" aria-controls="ask-blender">
                  <span>{copy.faq.localQ}</span>
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </summary>
                <div className="guide-aside">
                  <p>
                    {copy.faq.localA}
                    <a href="#blender-codex">{copy.faq.blend}</a>
                  </p>
                  <p>{copy.faq.guide}</p>
                  <p>
                    <a className="textlink" href={copy.faq.codex} target="_blank" rel="noopener">
                      {copy.faq.codexLabel}
                      <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                    </a>{' '}
                    <a className="textlink" href={copy.faq.article} target="_blank" rel="noopener">
                      {copy.faq.read}
                      <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                    </a>
                  </p>
                </div>
              </details>
              <details name="mcp-faq" data-faq-item="true" id="ask-5">
                <summary data-read="ask-5" aria-haspopup="dialog">
                  <span>{copy.faq.creditsQ}</span>
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </summary>
                <div className="guide-aside">
                  <p>{copy.faq.creditsA}</p>
                  <p>
                    <a href={copy.faq.billing} target="_blank" rel="noopener">
                      {copy.faq.add}
                    </a>
                  </p>
                </div>
              </details>
              <details name="mcp-faq" data-faq-item="true" id="ask-6">
                <summary data-read="ask-6" aria-haspopup="dialog">
                  <span>{copy.faq.libraryQ}</span>
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </summary>
                <div className="guide-aside">
                  <p>{copy.faq.libraryA}</p>
                </div>
              </details>
              <details name="mcp-faq" data-faq-item="true" id="ask-7">
                <summary data-read="ask-7" aria-haspopup="dialog">
                  <span>{copy.faq.disconnectQ}</span>
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </summary>
                <div className="guide-aside">
                  <p>{copy.faq.disconnectA}</p>
                  <p>
                    <a className="textlink" href="/account/connections" target="_blank" rel="noopener">
                      {copy.faq.connections}
                      <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                    </a>
                  </p>
                </div>
              </details>
            </div>
          </div>
        </div>
      </section>
      <section id="your-turn">
        <picture>
          <source media="(max-width:680px)" srcSet="/media/mcp/showcase/wave-mobile.webp" />
          <Image
            sizes="(max-width: 740px) 92vw, 54vw"
            loading="lazy"
            width="2172"
            height="724"
            alt=""
            aria-hidden="true"
            src="/media/mcp/showcase/wave-wide.webp"
          />
        </picture>
        <div className="pagewidth">
          <h2>
            {copy.hubCta.title}
            <br />
            <em>{copy.hubCta.emphasis}</em>
          </h2>
          <div className="pair-acts">
            <a className="install" href="#integrations">
              {copy.hubCta.connect}
            </a>
            <a className="textlink" href={copy.hubCta.guide}>
              {copy.hubCta.chatgpt}
              <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
