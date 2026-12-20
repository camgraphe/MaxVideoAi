import { McpDirectoryInstallLink } from '../McpDirectoryInstallLink.client';
import type { GuideProps } from './copy';
export function ManualSetup({ copy, locale, installHref }: GuideProps) {
  return (
    <>
      <section className="workhelp">
        <p>{copy.manual.when}</p>
        <div className="helpaccess">
          <McpDirectoryInstallLink client="chatgpt" locale={locale} href={installHref} className="install ">
            {copy.manual.install}
          </McpDirectoryInstallLink>
          <a href="https://help.openai.com/en/articles/20001256-plugins-in-chatgpt" target="_blank" rel="noopener">
            {copy.manual.guide}
          </a>
        </div>
        <ol className="instructions">
          <li>
            <h3>{copy.manual.open}</h3>
            <p>{copy.manual.enabled}</p>
          </li>
          <li>
            <h3>{copy.manual.setup}</h3>
            <p>{copy.manual.name}</p>
          </li>
          <li>
            <h3>{copy.manual.test}</h3>
            <p>{copy.manual.sample}</p>
          </li>
        </ol>
        <div className="endpoint">
          <h3>{copy.manual.address}</h3>
          <code>https://api.maxvideoai.com/mcp</code>
          <button type="button" data-copy-endpoint="true" data-copy="https://api.maxvideoai.com/mcp">
            {copy.manual.copyEndpoint}
          </button>
        </div>
        <article>
          <h3>{copy.manual.authorize}</h3>
          <p>{copy.manual.permissions}</p>
        </article>
        <article>
          <h3>{copy.manual.request}</h3>
          <p className="instructions-copy">{copy.manual.steps}</p>
          <button type="button" data-copy-install-instructions="true" data-copy={copy.manual.steps}>
            {copy.manual.copySteps}
          </button>
        </article>
        <article>
          <h3>{copy.manual.related}</h3>
          <div className="related">
            <a href="#start">ChatGPT</a>
            <a href={copy.manual.claude} target="_blank" rel="noopener">
              Claude
            </a>
            <a href={copy.manual.codex} target="_blank" rel="noopener">
              Codex
            </a>
            <a href={copy.manual.openclaw} target="_blank" rel="noopener">
              OpenClaw
            </a>
            <a href={copy.manual.n8n} target="_blank" rel="noopener">
              n8n
            </a>
          </div>
        </article>
      </section>
    </>
  );
}
