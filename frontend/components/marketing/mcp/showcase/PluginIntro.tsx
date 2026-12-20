import Image from 'next/image';
import { ArrowUpRight, Copy, Play } from 'lucide-react';
import { McpDirectoryInstallLink } from '../McpDirectoryInstallLink.client';
import type { GuideProps } from './copy';
import { connectionDuration, posterFor } from './media';

export function PluginIntro({ copy, locale, installHref }: GuideProps) {
  return (
    <>
      <section className="moviehero pluginHero" id="start">
        <div className="plugBody">
          <div className="plugin-lead">
            <h1>
              {copy.plugin.title}
              <br />
              {copy.plugin.prep}
              <em>ChatGPT.</em>
            </h1>
            <p>{copy.plugin.pitch}</p>
            <strong>{copy.plugin.notice}</strong>
            <div>
              <a className="textlink" href={copy.plugin.billing} target="_blank" rel="noopener">
                {copy.plugin.topUp}
                <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
              </a>
              <span>{copy.plugin.noSub}</span>
            </div>
            <button className="proof-link" data-proof="chat" aria-haspopup="dialog">
              <span className="proof-zoom">
                <Image
                  unoptimized
                  loading="lazy"
                  src="/media/mcp/hub-redesign/maya-chatgpt.webp"
                  width="70"
                  height="42"
                  alt=""
                  aria-hidden="true"
                />
              </span>
              <span>{copy.plugin.proof}</span>
              <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
            </button>
          </div>
          <div className="plugin-listing" aria-label={copy.plugin.label}>
            <div className="listing-head">
              <Image
                unoptimized
                loading="lazy"
                width="40"
                height="40"
                src="/assets/branding/logo-mark.svg"
                alt=""
                aria-hidden="true"
              />
              <div>
                <strong>MaxVideoAI</strong>
                <small>{copy.plugin.type}</small>
              </div>
              <McpDirectoryInstallLink client="chatgpt" locale={locale} href={installHref} className="install">
                {copy.plugin.action}
              </McpDirectoryInstallLink>
            </div>
            <div className="starter-prompts">
              {copy.plugin.prompts.map((prompt) => (
                <button
                  type="button"
                  className="list-prompt"
                  data-copy={prompt}
                  key={prompt}
                  title={copy.plugin.copy}
                  aria-label={copy.plugin.copy + ' · ' + prompt}
                >
                  <Image
                    unoptimized
                    alt=""
                    aria-hidden="true"
                    width="40"
                    height="40"
                    src="/assets/branding/logo-mark.svg"
                  />
                  <span>MaxVideoAI</span>
                  <strong>{prompt}</strong>
                  <i>
                    <Copy size={24} aria-hidden="true" />
                  </i>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
      <nav className="localnav" aria-label={copy.pluginNav.label}>
        <div className="pagewidth">
          <a className="wordmark" href="#start">
            MaxVideoAI{' '}
            <span>
              {copy.pluginNav.preposition}
              <em>ChatGPT</em>
            </span>
          </a>
          <div className="jumplinks">
            <a href="#setup">{copy.pluginNav.setup}</a>
            <a href="#first-video">Prompts</a>
            <a href="#examples">{copy.pluginNav.films}</a>
            <a href="#fizz">FIZZ</a>
            <a href="#credits">{copy.pluginNav.credits}</a>
            <a href="#help">FAQ</a>
          </div>
          <McpDirectoryInstallLink client="chatgpt" locale={locale} href={installHref} className="install">
            {copy.pluginNav.install}
          </McpDirectoryInstallLink>
        </div>
      </nav>
      <section id="setup" className="zone">
        <div className="pagewidth">
          <h2 id="directory-setup-title">
            {copy.setup.title}
            <em>{copy.setup.emphasis}</em>
          </h2>
          <p className="setup-summary">{copy.setup.intro}</p>
          <div className="kickoff">
            <div>
              <ol className="guide-note">
                <li>
                  <div>
                    <h3>{copy.setup.connect}</h3>
                    <p>
                      {copy.setup.afterInstall}
                      <a href={copy.setup.signin} target="_blank" rel="noopener">
                        {copy.setup.signInLabel}
                      </a>
                      {copy.setup.or}
                      <a href={copy.setup.signup} target="_blank" rel="noopener">
                        {copy.setup.signUpLabel}
                      </a>
                      .
                    </p>
                  </div>
                </li>
                <li>
                  <div>
                    <h3>{copy.setup.balance}</h3>
                    <p>
                      {copy.setup.plan}
                      <a href={copy.setup.billing} target="_blank" rel="noopener">
                        {copy.setup.add}
                      </a>
                      {copy.setup.condition}
                    </p>
                  </div>
                </li>
                <li>
                  <div>
                    <h3>{copy.setup.approve}</h3>
                    <p>{copy.setup.instructions}</p>
                  </div>
                </li>
              </ol>
              <div className="pair-acts">
                <McpDirectoryInstallLink client="chatgpt" locale={locale} href={installHref} className="install">
                  {copy.setup.install}
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </McpDirectoryInstallLink>
                <a className="textlink" href="#first-video">
                  {copy.setup.start}
                </a>
              </div>
            </div>
            <article>
              <button
                data-film="36"
                className="play-poster"
                title={copy.setup.connectHint}
                aria-label={`${copy.setup.connectLabel} · ${connectionDuration}`}
              >
                <span className="posterPic">
                  <Image
                    sizes="(max-width: 740px) 92vw, 54vw"
                    loading="lazy"
                    decoding="async"
                    width="752"
                    height="423"
                    alt=""
                    aria-hidden="true"
                    src={posterFor('36')}
                  />
                  <i>
                    <Play aria-hidden="true" size={24} strokeWidth={1.65} fill="currentColor" />
                  </i>
                  <time>{connectionDuration}</time>
                </span>
                <strong>{copy.setup.connectLesson}</strong>
              </button>
            </article>
            <article>
              <button
                data-film="37"
                className="play-poster"
                title={copy.setup.productHint}
                aria-label={copy.setup.productLabel}
              >
                <span className="posterPic">
                  <Image
                    sizes="(max-width: 740px) 92vw, 54vw"
                    loading="lazy"
                    decoding="async"
                    width="752"
                    height="423"
                    alt=""
                    aria-hidden="true"
                    src="/media/mcp/showcase/print-37.jpg"
                  />
                  <i>
                    <Play aria-hidden="true" size={24} strokeWidth={1.65} fill="currentColor" />
                  </i>
                  <time>0:35</time>
                </span>
                <strong>{copy.setup.productLesson}</strong>
              </button>
            </article>
          </div>
          <div className="mobile-setup" id="mobile">
            <h3>{copy.setup.mobile}</h3>
            <div>
              <p>{copy.setup.mobileInfo}</p>
              <p className="project-links">
                <a
                  href="https://help.openai.com/en/articles/20001256-plugins-in-chatgpt"
                  target="_blank"
                  rel="noopener"
                >
                  {copy.setup.mobileDoc}
                </a>
                <a
                  href="https://help.openai.com/en/articles/20001274-chatgpt-voice"
                  target="_blank"
                  rel="noopener"
                  aria-label={copy.setup.cameraHint}
                >
                  {copy.setup.camera}
                </a>
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
