import { ArrowUpRight } from 'lucide-react';
import { McpDirectoryInstallLink } from '../McpDirectoryInstallLink.client';
import type { GuideProps } from './copy';
export function AccountHelp({ copy, locale, installHref }: GuideProps) {
  return (
    <>
      <section className="workhelp">
        <h2>{copy.account.title}</h2>
        <div className="helpaccess">
          <McpDirectoryInstallLink client="chatgpt" locale={locale} href={installHref} className="install ">
            {copy.account.install}
          </McpDirectoryInstallLink>
          <a href="https://help.openai.com/en/articles/20001256-plugins-in-chatgpt" target="_blank" rel="noopener">
            {copy.account.guide}
          </a>
        </div>
        <details name="integration-faq" data-faq-item="true">
          <summary>{copy.account.connectQ}</summary>
          <p>{copy.account.connectA}</p>
          <a href="https://help.openai.com/en/articles/20001256-plugins-in-chatgpt" target="_blank" rel="noopener">
            {copy.account.openai}
          </a>
        </details>
        <details name="integration-faq" data-faq-item="true">
          <summary>{copy.account.existingQ}</summary>
          <p>{copy.account.existingA}</p>
          <a href={copy.account.wallet} target="_blank" rel="noopener">
            {copy.account.credits}
          </a>
        </details>
        <details name="integration-faq" data-faq-item="true">
          <summary>{copy.account.toolsQ}</summary>
          <p>{copy.account.toolsA}</p>
          <a href={copy.account.tools}>{copy.account.explore}</a>
        </details>
        <details name="integration-faq" data-faq-item="true">
          <summary>{copy.account.reelQ}</summary>
          <p>{copy.account.reelA}</p>
          <a href={copy.account.studio} target="_blank" rel="noopener">
            {copy.account.openStudio}
          </a>
        </details>
        <details name="integration-faq" data-faq-item="true">
          <summary>{copy.account.photoQ}</summary>
          <p>{copy.account.photoA}</p>
          <a href="#fizz">{copy.account.tutorial}</a>
        </details>
        <details name="integration-faq" data-faq-item="true">
          <summary>{copy.account.comparisonQ}</summary>
          <p>{copy.account.comparisonA}</p>
          <a href={copy.account.comparison} target="_blank" rel="noopener">
            {copy.account.compare}
          </a>
        </details>
        <details name="integration-faq" data-faq-item="true">
          <summary>{copy.account.resultsQ}</summary>
          <p>{copy.account.resultsA}</p>
          <a href="/app/studio" target="_blank" rel="noopener">
            {copy.account.studioLink}
          </a>
        </details>
        <details name="integration-faq" data-faq-item="true">
          <summary>{copy.account.musicQ}</summary>
          <p>{copy.account.musicA}</p>
          <a href={copy.account.audio}>{copy.account.voice}</a>
        </details>
        <details name="integration-faq" data-faq-item="true">
          <summary>{copy.account.editorQ}</summary>
          <p>{copy.account.editorA}</p>
          <a href={copy.account.blog} target="_blank" rel="noopener">
            {copy.account.read}
          </a>
        </details>
        <details name="integration-faq" data-faq-item="true">
          <summary>{copy.account.stagingQ}</summary>
          <p>{copy.account.stagingA}</p>
        </details>
        <details name="integration-faq" data-faq-item="true">
          <summary>{copy.account.assistantQ}</summary>
          <p>{copy.account.assistantA}</p>
        </details>
        <details name="integration-faq" data-faq-item="true">
          <summary>{copy.account.sessionQ}</summary>
          <p>{copy.account.sessionA}</p>
        </details>
        <details name="integration-faq" data-faq-item="true">
          <summary>{copy.account.balanceQ}</summary>
          <p>{copy.account.balanceA}</p>
        </details>
        <details name="integration-faq" data-faq-item="true">
          <summary>{copy.account.lostQ}</summary>
          <p>{copy.account.lostA}</p>
        </details>
        <div className="morelinks">
          <McpDirectoryInstallLink client="chatgpt" locale={locale} href={installHref} className="mcp-text-link">
            {copy.account.listing} ↗
          </McpDirectoryInstallLink>
          <a href={copy.account.signin} target="_blank" rel="noopener noreferrer">
            {copy.account.login}
          </a>
          <a href={copy.account.signup} target="_blank" rel="noopener noreferrer">
            {copy.account.register}
          </a>
          <a href={copy.account.wallet} target="_blank" rel="noopener noreferrer">
            {copy.account.accountCredits}
          </a>
        </div>
        <details name="integration-faq" data-faq-item="true">
          <summary>{copy.account.disconnectQ}</summary>
          <p>{copy.account.disconnectA}</p>
          <a className="textlink" href="/account/connections" target="_blank" rel="noopener">
            {copy.account.settings}
            <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
          </a>
        </details>
      </section>
    </>
  );
}
