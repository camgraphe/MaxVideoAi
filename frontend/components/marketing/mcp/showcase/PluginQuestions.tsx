import Image from 'next/image';
import { ArrowUpRight, Play } from 'lucide-react';
import type { GuideProps } from './copy';
export function PluginQuestions({ copy }: GuideProps) {
  return (
    <>
      <section id="help" className="zone">
        <div className="pagewidth answer-room">
          <h2>
            {copy.help.title}
            <em>{copy.help.emphasis}</em>
          </h2>
          <div className="question-index">
            <div className="qa-rows" aria-label="FAQ">
              <button data-question="0" id="question-0" aria-controls="ans-youtube">
                <Image
                  unoptimized
                  loading="lazy"
                  decoding="async"
                  width="280"
                  height="158"
                  src="/media/mcp/showcase/thumb-youtube.jpg"
                  alt=""
                  aria-hidden="true"
                />
                <span>{copy.help.youtube}</span>
              </button>
              <button data-question="1" id="question-1" aria-controls="ans-vertical">
                <Image
                  unoptimized
                  loading="lazy"
                  decoding="async"
                  width="280"
                  height="158"
                  src="/media/mcp/showcase/print-rose.jpg"
                  alt=""
                  aria-hidden="true"
                />
                <span>{copy.help.reel}</span>
              </button>
              <button data-question="2" id="question-2" aria-controls="ans-price">
                <Image
                  unoptimized
                  loading="lazy"
                  decoding="async"
                  width="280"
                  height="158"
                  src="/media/mcp/showcase/thumb-price.jpg"
                  alt=""
                  aria-hidden="true"
                />
                <span>{copy.help.amount}</span>
              </button>
              <button data-question="3" id="question-3" aria-controls="ans-blender">
                <Image
                  unoptimized
                  loading="lazy"
                  decoding="async"
                  width="280"
                  height="158"
                  src="/media/mcp/showcase/thumb-blender.jpg"
                  alt=""
                  aria-hidden="true"
                />
                <span>{copy.help.blender}</span>
              </button>
              <button data-question="4" id="question-4" aria-controls="ans-billing">
                <Image
                  unoptimized
                  loading="lazy"
                  decoding="async"
                  width="280"
                  height="158"
                  src="/media/mcp/showcase/thumb-billing.jpg"
                  alt=""
                  aria-hidden="true"
                />
                <span>{copy.help.credit}</span>
              </button>
              <button data-question="5" id="question-5" aria-controls="ans-connect">
                <Image
                  unoptimized
                  loading="lazy"
                  decoding="async"
                  width="280"
                  height="158"
                  src="/media/mcp/showcase/thumb-connect.jpg"
                  alt=""
                  aria-hidden="true"
                />
                <span>{copy.help.connect}</span>
              </button>
            </div>
            <div className="help-row">
              <button data-help="common">{copy.help.more}</button>
            </div>
          </div>
          <div className="answer-bank">
            <div id="ans-youtube" className="still-answer" aria-labelledby="question-0">
              <button className="qaMotion" aria-label={copy.help.viewYoutube} data-film="fizz" data-time="108.54">
                <Image
                  sizes="(max-width: 740px) 92vw, 54vw"
                  loading="lazy"
                  decoding="async"
                  width="1088"
                  height="612"
                  src="/media/mcp/showcase/faq-youtube.jpg"
                  alt=""
                  aria-hidden="true"
                />
                <span>
                  <Play aria-hidden="true" size={24} strokeWidth={1.65} fill="currentColor" />
                </span>
              </button>
              <p>{copy.help.youtubeAnswer}</p>
              <div className="question-action">
                <button data-long="">{copy.help.promptYoutube}</button>
              </div>
            </div>
            <div id="ans-vertical" className="still-answer" aria-labelledby="question-1">
              <button className="qaMotion" aria-label={copy.help.viewReel} data-film="rose-vertical">
                <Image
                  sizes="(max-width: 740px) 92vw, 54vw"
                  loading="lazy"
                  decoding="async"
                  width="1088"
                  height="612"
                  src="/media/mcp/showcase/print-rose.jpg"
                  alt=""
                  aria-hidden="true"
                />
                <span>
                  <Play aria-hidden="true" size={24} strokeWidth={1.65} fill="currentColor" />
                </span>
              </button>
              <p>{copy.help.reelAnswer}</p>
              <div className="question-action">
                <button data-reel="">{copy.help.promptReel}</button>
                <a href="#social-ads">{copy.help.formats}</a>
              </div>
            </div>
            <div id="ans-price" className="still-answer" aria-labelledby="question-2">
              <button className="qaMotion" aria-label={copy.help.viewDress} data-film="dress" data-time="0">
                <Image
                  sizes="(max-width: 740px) 92vw, 54vw"
                  loading="lazy"
                  decoding="async"
                  width="1088"
                  height="612"
                  src="/media/mcp/showcase/faq-price.jpg"
                  alt=""
                  aria-hidden="true"
                />
                <span>
                  <Play aria-hidden="true" size={24} strokeWidth={1.65} fill="currentColor" />
                </span>
              </button>
              <p>{copy.help.priceAnswer}</p>
              <div className="question-action">
                <button data-film="dress">{copy.help.shortAd}</button>
              </div>
            </div>
            <div id="ans-blender" className="still-answer" aria-labelledby="question-3">
              <button className="qaMotion" aria-label={copy.help.viewFizzle} data-film="fizz" data-time="0">
                <Image
                  sizes="(max-width: 740px) 92vw, 54vw"
                  loading="lazy"
                  decoding="async"
                  width="1088"
                  height="612"
                  src="/media/mcp/showcase/faq-blender.jpg"
                  alt=""
                  aria-hidden="true"
                />
                <span>
                  <Play aria-hidden="true" size={24} strokeWidth={1.65} fill="currentColor" />
                </span>
              </button>
              <p>{copy.help.blenderAnswer}</p>
              <div className="question-action">
                <a href={copy.help.guide} target="_blank" rel="noopener">
                  {copy.help.post}
                </a>
                <a data-creation-host-scope="" href={copy.help.codex}>
                  {copy.help.edit}
                </a>
              </div>
            </div>
            <div id="ans-billing" className="still-answer" aria-labelledby="question-4">
              <button className="qaMotion" aria-label={copy.help.viewSoundcheck} data-film="boom" data-time="0">
                <Image
                  sizes="(max-width: 740px) 92vw, 54vw"
                  loading="lazy"
                  decoding="async"
                  width="1088"
                  height="612"
                  src="/media/mcp/showcase/faq-billing.jpg"
                  alt=""
                  aria-hidden="true"
                />
                <span>
                  <Play aria-hidden="true" size={24} strokeWidth={1.65} fill="currentColor" />
                </span>
              </button>
              <p>{copy.help.creditAnswer}</p>
              <div className="question-action">
                <a href={copy.help.wallet} target="_blank" rel="noopener">
                  {copy.help.add}
                </a>
              </div>
            </div>
            <div id="ans-connect" className="still-answer" aria-labelledby="question-5">
              <button className="qaMotion" aria-label={copy.help.viewConnect} data-film="36" data-time="0">
                <Image
                  sizes="(max-width: 740px) 92vw, 54vw"
                  loading="lazy"
                  decoding="async"
                  width="1088"
                  height="612"
                  src="/media/mcp/showcase/faq-connect.jpg"
                  alt=""
                  aria-hidden="true"
                />
                <span>
                  <Play aria-hidden="true" size={24} strokeWidth={1.65} fill="currentColor" />
                </span>
              </button>
              <p>{copy.help.connectAnswer}</p>
              <div className="question-action">
                <button data-film="36">{copy.help.watch}</button>
              </div>
            </div>
          </div>
          <div className="connect-links">
            <div className="setup-support">
              <h3>{copy.support.missing}</h3>
              <p>{copy.support.check}</p>
            </div>
            <article className="custom-setup" id="custom-mcp">
              <h3>{copy.support.custom}</h3>
              <p>{copy.support.when}</p>
              <button data-help="advanced" id="advanced-setup" className="setup-project-links">
                {copy.support.settings}
              </button>
            </article>
            <div className="support-links">
              <a className="textlink" href="/account/connections" target="_blank" rel="noopener">
                {copy.support.connections}
                <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
              </a>
              <a className="textlink" href={copy.support.docs} target="_blank" rel="noopener">
                {copy.support.guide}
                <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
              </a>
              <a className="textlink" href={copy.support.contact} target="_blank" rel="noopener">
                {copy.support.support}
                <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
