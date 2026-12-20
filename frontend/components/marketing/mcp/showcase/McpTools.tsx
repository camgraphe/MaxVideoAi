import Image from 'next/image';
import { Tracks } from './media';
import {
  ArrowUpRight,
  Copy,
  Play,
  Clapperboard,
  Film,
  Image as ImageIcon,
  Crop,
  AudioLines,
  Captions,
  ChevronsLeftRight,
} from 'lucide-react';
import type { GuideProps } from './copy';
import films from './film-sources.json';
export function McpTools({ copy, locale }: GuideProps) {
  return (
    <>
      <section id="tools" className="zone">
        <div className="pagewidth">
          <span id="subtitles" aria-hidden="true" />
          <span id="audio" aria-hidden="true" />
          <div className="moretitle">
            <h2>
              {copy.workTitle.title}
              <em>{copy.workTitle.emphasis}</em>
            </h2>
            <a className="integrations-catalog" href={copy.workTitle.url} target="_blank" rel="noopener">
              {copy.workTitle.more}
            </a>
          </div>
          <div className="workbench">
            <div className="picks" role="tablist" aria-orientation="vertical" aria-label={copy.tools.label}>
              <button
                type="button"
                role="tab"
                id="choose-generate"
                aria-controls="panel-generate"
                aria-selected="false"
                tabIndex={-1}
                data-pick="0"
              >
                <Clapperboard aria-hidden="true" size={24} strokeWidth={1.65} />
                <span>{copy.tools.generate}</span>
              </button>
              <button
                type="button"
                role="tab"
                id="choose-edit"
                aria-controls="panel-edit"
                aria-selected="true"
                tabIndex={0}
                data-pick="1"
              >
                <Film aria-hidden="true" size={24} strokeWidth={1.65} />
                <span>{copy.tools.edit}</span>
              </button>
              <button
                type="button"
                role="tab"
                id="choose-images"
                aria-controls="panel-images"
                aria-selected="false"
                tabIndex={-1}
                data-pick="2"
              >
                <ImageIcon aria-hidden="true" size={24} strokeWidth={1.65} />
                <span>{copy.tools.images}</span>
              </button>
              <button
                type="button"
                role="tab"
                id="choose-modify"
                aria-controls="panel-modify"
                aria-selected="false"
                tabIndex={-1}
                data-pick="3"
              >
                <Crop aria-hidden="true" size={24} strokeWidth={1.65} />
                <span>{copy.tools.modify}</span>
              </button>
              <button
                type="button"
                role="tab"
                id="choose-audio"
                aria-controls="panel-audio"
                aria-selected="false"
                tabIndex={-1}
                data-pick="4"
              >
                <AudioLines aria-hidden="true" size={24} strokeWidth={1.65} />
                <span>{copy.tools.audio}</span>
              </button>
              <button
                type="button"
                role="tab"
                id="choose-subtitles"
                aria-controls="panel-subtitles"
                aria-selected="false"
                tabIndex={-1}
                data-pick="5"
              >
                <Captions aria-hidden="true" size={24} strokeWidth={1.65} />
                <span>{copy.tools.subtitles}</span>
              </button>
            </div>
            <div className="deck">
              <div
                id="panel-generate"
                className="pane"
                role="tabpanel"
                aria-labelledby="choose-generate"
                inert
                aria-hidden="true"
              >
                <div className="screen" id="wind">
                  <video
                    playsInline
                    controls
                    preload="none"
                    id="cloth"
                    aria-label={copy.tools.generate}
                    data-poster="/media/mcp/showcase/demo-cloth.jpg"
                    src={films['cloth']}
                  ></video>
                  <Image
                    sizes="(max-width: 740px) 92vw, 54vw"
                    width="700"
                    height="394"
                    id="roof"
                    loading="lazy"
                    src="/media/mcp/showcase/toit-v6.jpg"
                    alt={copy.tools.reference}
                    hidden
                  />
                </div>
                <div className="choice">
                  <span>{copy.tools.duration}</span>
                  <div>
                    <button data-wind="0" aria-pressed="false">
                      {copy.tools.reference}
                    </button>
                    <button data-wind="1" aria-pressed="true">
                      {copy.tools.result}
                    </button>
                  </div>
                </div>
              </div>
              <div id="panel-edit" className="pane" role="tabpanel" aria-labelledby="choose-edit">
                <div className="screen cut">
                  <video
                    playsInline
                    controls
                    preload="none"
                    id="jumpcut"
                    aria-label={copy.tools.jumpAlt}
                    poster="/media/mcp/showcase/demo-cut-jump.jpg"
                    src={films['cut-jump']}
                  ></video>
                  <video
                    playsInline
                    controls
                    preload="none"
                    id="sipcut"
                    aria-label={copy.tools.sipAlt}
                    data-poster="/media/mcp/showcase/demo-cut-sip.jpg"
                    src={films['cut-sip']}
                    hidden
                  ></video>
                  <button id="cutstart" aria-label={copy.tools.playEdit}>
                    <Play aria-hidden="true" size={24} strokeWidth={1.65} fill="currentColor" />
                  </button>
                </div>
                <div className="editline" role="group" aria-label={copy.tools.order}>
                  <button className="piece" data-piece="jump" aria-label={copy.tools.jump}>
                    <Image
                      unoptimized
                      loading="lazy"
                      alt=""
                      aria-hidden="true"
                      width="480"
                      height="90"
                      src="/media/mcp/showcase/strip-jump.jpg"
                    />
                  </button>
                  <button className="piece" data-piece="sip" aria-label={copy.tools.sip}>
                    <Image
                      unoptimized
                      loading="lazy"
                      alt=""
                      aria-hidden="true"
                      width="480"
                      height="90"
                      src="/media/mcp/showcase/strip-sip.jpg"
                    />
                  </button>
                  <button className="piece" data-piece="crew" aria-label={copy.tools.crew}>
                    <Image
                      unoptimized
                      loading="lazy"
                      alt=""
                      aria-hidden="true"
                      width="480"
                      height="90"
                      src="/media/mcp/showcase/strip-crew.jpg"
                    />
                  </button>
                  <i id="pin"></i>
                </div>
                <div className="choice">
                  <span>{copy.tools.choose}</span>
                  <div>
                    <button data-order="0" aria-pressed="true">
                      {copy.tools.jumpFirst}
                    </button>
                    <button data-order="1" aria-pressed="false">
                      {copy.tools.sipFirst}
                    </button>
                  </div>
                </div>
              </div>
              <div
                id="panel-images"
                className="pane"
                role="tabpanel"
                aria-labelledby="choose-images"
                inert
                aria-hidden="true"
              >
                <div className="screen">
                  <Image
                    unoptimized
                    width="1056"
                    height="594"
                    src="/media/mcp/showcase/still-eclipse.jpg"
                    id="art"
                    loading="lazy"
                    alt={copy.tools.eclipse}
                  />
                </div>
                <div className="refs">
                  <button
                    data-still="eclipse"
                    aria-label={copy.tools.eclipse}
                    title={copy.tools.eclipse}
                    aria-pressed="true"
                  >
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
                  <button data-still="ink" aria-label={copy.tools.ink} title={copy.tools.ink} aria-pressed="false">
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
                  <button
                    data-still="whale"
                    aria-label={copy.tools.whale}
                    title={copy.tools.whale}
                    aria-pressed="false"
                  >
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
                  <button
                    data-still="opera"
                    aria-label={copy.tools.opera}
                    title={copy.tools.opera}
                    aria-pressed="false"
                  >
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
                  <button
                    data-still="galaxy"
                    aria-label={copy.tools.galaxy}
                    title={copy.tools.galaxy}
                    aria-pressed="false"
                  >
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
              </div>
              <div
                id="panel-modify"
                className="pane"
                role="tabpanel"
                aria-labelledby="choose-modify"
                inert
                aria-hidden="true"
              >
                <div className="screen" id="compare">
                  <video
                    id="silk"
                    aria-label={copy.tools.edited}
                    muted
                    playsInline
                    preload="none"
                    data-poster="/media/mcp/showcase/demo-silk.jpg"
                    src={films['silk']}
                  ></video>
                  <video
                    id="cotton"
                    aria-label="Original"
                    muted
                    playsInline
                    preload="none"
                    data-poster="/media/mcp/showcase/demo-cotton.jpg"
                    src={films['cotton']}
                  ></video>
                  <div className="wipe">
                    <i>
                      <ChevronsLeftRight aria-hidden="true" size={24} strokeWidth={1.65} />
                    </i>
                  </div>
                  <input
                    id="shutter"
                    type="range"
                    min={0}
                    max={100}
                    defaultValue={50}
                    aria-label={copy.tools.wipe}
                  />
                  <button id="swing" aria-label={copy.tools.play}>
                    <Play aria-hidden="true" size={24} strokeWidth={1.65} fill="currentColor" />
                  </button>
                </div>
                <div className="choice">
                  <span>{copy.tools.length}</span>
                  <div>
                    <button data-cloth="0" aria-pressed="false">
                      Original
                    </button>
                    <button data-cloth="1" aria-pressed="true">
                      {copy.tools.compare}
                    </button>
                    <button data-cloth="2" aria-pressed="false">
                      {copy.tools.edited}
                    </button>
                  </div>
                </div>
              </div>
              <div
                id="panel-audio"
                className="pane"
                role="tabpanel"
                aria-labelledby="choose-audio"
                inert
                aria-hidden="true"
              >
                <div className="screen">
                  <video
                    playsInline
                    controls
                    preload="none"
                    id="brian"
                    aria-label="Brian"
                    data-poster="/media/mcp/showcase/demo-voice-brian.jpg"
                    src={films['voice-brian']}
                  ></video>
                  <video
                    playsInline
                    controls
                    preload="none"
                    id="chris"
                    aria-label="Chris"
                    data-poster="/media/mcp/showcase/demo-voice-chris.jpg"
                    src={films['voice-chris']}
                    hidden
                  ></video>
                </div>
                <div className="choice">
                  <span>{copy.tools.script}</span>
                  <div>
                    <button data-voice="0" aria-pressed="true">
                      Brian
                    </button>
                    <button data-voice="1" aria-pressed="false">
                      Chris
                    </button>
                  </div>
                </div>
              </div>
              <div
                id="panel-subtitles"
                className="pane"
                role="tabpanel"
                aria-labelledby="choose-subtitles"
                inert
                aria-hidden="true"
              >
                <div className="ccmovie">
                  <video
                    id="gala"
                    aria-label={copy.tools.subtitles}
                    src={films['gala']}
                    preload="none"
                    playsInline
                    data-poster="/media/mcp/showcase/demo-gala.jpg"
                  >
                    <Tracks id="gala" aria-label={copy.tools.subtitles} locale={locale} />
                  </video>
                  <button id="ccstart" aria-label={copy.tools.watch}>
                    <span>
                      <i>
                        <Play aria-hidden="true" size={20} strokeWidth={1.65} fill="currentColor" />
                      </i>
                      Same Frame <time>1:23</time>
                    </span>
                  </button>
                </div>
                <div className="ccstrip">
                  <span id="ccsample" dir="auto"></span>
                </div>
                <div className="langs">
                  <button data-cc="en" aria-pressed={copy.tools.english === 'true'}>
                    English
                  </button>
                  <button data-cc="fr" aria-pressed={copy.tools.french === 'true'}>
                    Français
                  </button>
                  <button data-cc="es" aria-pressed={copy.tools.spanish === 'true'}>
                    Español
                  </button>
                  <button data-cc="off" aria-pressed="false">
                    {copy.tools.off}
                  </button>
                </div>
              </div>
            </div>
            <div className="explain">
              <div className="film-notes">
                <p data-text="0" aria-hidden="true">
                  {copy.tools.videoInfo}
                </p>
                <p data-text="1">{copy.tools.editInfo}</p>
                <p data-text="2" aria-hidden="true">
                  {copy.tools.imagesInfo}
                </p>
                <p data-text="3" aria-hidden="true">
                  {copy.tools.modifyInfo}
                </p>
                <p data-text="4" aria-hidden="true">
                  {copy.tools.audioInfo}
                  <a className="music-clip" href={copy.tools.music}>
                    {copy.tools.musicLabel}
                  </a>
                </p>
                <p data-text="5" aria-hidden="true">
                  {copy.tools.subtitleInfo}
                </p>
              </div>
              <div className="do">
                <button className="takecopy" id="actioncopy" data-copy={copy.tools.timeline}>
                  <Copy aria-hidden="true" size={24} strokeWidth={1.65} />
                  <span>{copy.tools.copy}</span>
                </button>
                <button id="preview">{copy.tools.preview}</button>
              </div>
              <div className="moreedit">
                <button id="tool-action">{copy.tools.tutorial}</button>
              </div>
            </div>
          </div>
          <div id="setup" className="recut-proof">
            <div className="recut-example" id="real-result">
              <span>{copy.proof.title}</span>
              <a
                href={copy.proof.chatLink}
                className="recut-link"
                data-proof="chat"
                aria-label={copy.proof.chatLabel}
              >
                <Image
                  unoptimized
                  loading="lazy"
                  src="/brand/partners/openai/openai-mark-light.svg"
                  alt=""
                  aria-hidden="true"
                  width="18"
                  height="18"
                />
                ChatGPT
                <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
              </a>
              <button
                data-proof="claude"
                className="recut-link"
                id="claude-video-result"
                aria-label={copy.proof.claudeLabel}
              >
                <Image
                  unoptimized
                  loading="lazy"
                  src="/brand/partners/anthropic/claude-mark-light.svg"
                  alt=""
                  aria-hidden="true"
                  width="18"
                  height="18"
                />
                Claude
                <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
              </button>
            </div>
            <div id="first-video" className="recut-first">
              <a className="textlink" href="#first-video" data-starter="" id="assistant-first-request-text">
                {copy.proof.plan}
                <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
