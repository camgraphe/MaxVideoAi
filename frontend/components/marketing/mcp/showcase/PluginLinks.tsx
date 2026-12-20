import Image from 'next/image';
import { ArrowUpRight } from 'lucide-react';
import { McpDirectoryInstallLink } from '../McpDirectoryInstallLink.client';
import type { GuideProps } from './copy';
export function PluginLinks({ copy, locale, installHref }: GuideProps) {
  return (
    <>
      <aside className="related-apps" aria-label={copy.related.label}>
        <span>{copy.related.question}</span>
        <div>
          <a className="client-note" href={copy.related.codex} target="_blank" rel="noopener">
            <Image
              unoptimized
              alt=""
              aria-hidden="true"
              width="24"
              height="24"
              loading="lazy"
              src="/media/mcp/guide-redesign/codex.png"
            />
            Codex
          </a>
          <a className="client-note" href={copy.related.claude} target="_blank" rel="noopener">
            <Image
              unoptimized
              alt=""
              aria-hidden="true"
              width="24"
              height="24"
              loading="lazy"
              src="/brand/partners/anthropic/claude-mark-light.svg"
            />
            Claude
          </a>
          <a className="client-note" href={copy.related.openclaw} target="_blank" rel="noopener">
            <Image
              unoptimized
              alt=""
              aria-hidden="true"
              width="24"
              height="24"
              loading="lazy"
              src="/brand/partners/mcp/openclaw-mark.svg"
            />
            OpenClaw
          </a>
          <a className="client-note" href={copy.related.n8n} target="_blank" rel="noopener">
            <Image
              unoptimized
              alt=""
              aria-hidden="true"
              width="24"
              height="24"
              loading="lazy"
              src="/brand/partners/mcp/n8n-mark.svg"
            />
            n8n
          </a>
        </div>
      </aside>
      <section id="your-turn">
        <Image
          sizes="(max-width: 740px) 92vw, 54vw"
          width="1056"
          height="594"
          loading="lazy"
          src="/media/mcp/showcase/still-galaxy.jpg"
          alt=""
          aria-hidden="true"
        />
        <div className="pagewidth" id="integrations">
          <h2>
            {copy.pluginCta.intro}
            <br />
            <em>{copy.pluginCta.emphasis}</em>
          </h2>
          <div className="pair-acts">
            <McpDirectoryInstallLink client="chatgpt" locale={locale} href={installHref} className="install">
              {copy.pluginCta.action}
            </McpDirectoryInstallLink>
            <a className="textlink" href={copy.pluginCta.hub}>
              {copy.pluginCta.more}
              <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
