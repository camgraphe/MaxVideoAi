import Image from 'next/image';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Copy, ChevronLeft, ChevronRight } from 'lucide-react';
import type { ViewerData } from './Showcase';
import { FilmNotes, Install, Prompt, filmName } from './FilmNotes';

export type Panel = { id: string; title: string; style: string; movie?: string; content: ReactNode };
type Props = { data: ViewerData };

// Use the text already rendered in the page for the mobile sheet. The source
// stays in place for fragment navigation and for the no-script fallback.
function Answer({ source, index, t }: { source: HTMLElement; index?: number; t: ViewerData['film'] }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.replaceChildren(...Array.from(source.children, (child) => child.cloneNode(true)));
    for (const image of el.querySelectorAll('img')) image.loading = 'eager';
    return () => el.replaceChildren();
  }, [source]);
  return (
    <>
      <div className={index === undefined ? 'answer-text' : 'answer-current'} ref={ref} />
      {index !== undefined && (
        <div className="next-answer">
          <span>{index + 1} / 6</span>
          <button aria-label={t.prev} data-reply={(index + 5) % 6}>
            <ChevronLeft />
          </button>
          <button aria-label={t.next} data-reply={(index + 1) % 6}>
            <ChevronRight />
          </button>
        </div>
      )}
    </>
  );
}

function Proof({ data, claude }: Props & { claude: boolean }) {
  const proof = claude ? data.hostProof : null;
  const pan = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(false);
  const center = () => {
    const el = pan.current;
    if (el) {
      el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
      el.scrollTop = 0;
    }
  };
  useLayoutEffect(() => setZoom(window.innerWidth < 680), []);
  useLayoutEffect(center, [zoom]);
  return (
    <>
      <div className={'proof-pan' + (zoom ? ' proof-enlarged' : '')} ref={pan} tabIndex={0}>
        <button
          className="zoom-proof"
          aria-label={data.film.zoom}
          aria-pressed={zoom}
          onClick={() => setZoom(!zoom)}
        >
          <Image
            unoptimized
            width={proof ? 1152 : 2048}
            height={proof ? 768 : 1050}
            onLoad={center}
            src={proof?.assetSrc || '/media/mcp/hub-redesign/maya-chatgpt.webp'}
            alt={proof?.alt || data.film.alt}
          />
        </button>
      </div>
      {proof && (
        <p className="comment">
          {proof.eyebrow} · {proof.caption}
        </p>
      )}
      <div className="toolsbar">
        {proof ? (
          <a className="guidebutton" href={data.claude}>
            Claude
          </a>
        ) : (
          <Install data={data} />
        )}
      </div>
    </>
  );
}

function EditBrief({ data, initial, request }: Props & { initial: number; request: string }) {
  const [format, setFormat] = useState(initial);
  const t = data.film;
  const value = [request, t.reelScript, t.longPrompt][format];
  return (
    <>
      <div className="usecases" role="group" aria-label={t.format}>
        {t.formats.map((text, i) => (
          <button key={text} data-genre={i} onClick={() => setFormat(i)} aria-pressed={format === i}>
            {text}
          </button>
        ))}
      </div>
      <Prompt data={data} value={value} title={t.gloss} />
      <p className="comment">{[t.timelineNote, t.copyNote, t.lengthCopy][format]}</p>
    </>
  );
}

function MatchPrompt({ data }: Props) {
  const { match, film: t } = data;
  return (
    <div className="xscript">
      <h2>{match.title}</h2>
      <p>{match.intro}</p>
      <div className="xrow">
        {match.scenes.map(({ time, label, play }, i) => (
          <button key={time} data-film="one" data-time={time} aria-label={play}>
            <Image
              unoptimized
              width="432"
              height="244"
              src={'/media/mcp/showcase/image-' + i + '.jpg'}
              alt=""
              aria-hidden="true"
            />
            <span>{label}</span>
          </button>
        ))}
      </div>
      <div className="toolsbar">
        <button className="xcopy" data-copy={match.prompt}>
          <Copy size={18} />
          {t.copy}
        </button>
        <Install data={data} />
        <button className="return" data-film="one">
          {t.returnTitle}
        </button>
      </div>
      <pre>{match.prompt}</pre>
    </div>
  );
}

export function panelFor(
  data: ViewerData,
  root: HTMLElement,
  id: string,
  account: ReactNode,
  manual: ReactNode,
): Panel | null {
  const t = data.film;
  const sheet = (title: string, style: string, content: ReactNode) => ({ id, title, style, content });
  const title = filmName(data, id);
  if (title)
    return {
      ...sheet(
        title,
        'watch' + (id === 'rose-vertical' ? ' vertical-player' : id === 'wind' ? ' clip-only' : ''),
        <FilmNotes id={id} data={data} />,
      ),
      movie: id,
    };
  if (id === 'help' && account) return sheet(t.access, 'supporting', account);
  if (id === 'advanced' && manual) return sheet(t.manual, 'supporting', manual);
  if (id === 'proof-chat' || (id === 'proof-claude' && data.hostProof))
    return sheet(
      id === 'proof-chat' ? t.app : 'MaxVideoAI · Claude',
      'supporting proof-dialog',
      <Proof data={data} claude={id === 'proof-claude'} />,
    );
  if (id === 'prompt') return sheet(t.titles.one, 'script', <MatchPrompt data={data} />);
  if (/^answer-[0-5]$/.test(id)) {
    const i = Number(id.slice(-1));
    const src = root.querySelectorAll<HTMLElement>('.still-answer')[i];
    const name = root.querySelectorAll('[data-question]')[i]?.textContent;
    if (src && name) return sheet(name, 'how answer-sheet', <Answer t={t} source={src} index={i} />);
  }
  if (/^ask-([0-7]|endpoint|blender)$/.test(id)) {
    const detail = root.querySelector('#' + id);
    const src = detail?.querySelector<HTMLElement>('.guide-aside');
    const name = detail?.querySelector('summary')?.textContent;
    if (src && name) return sheet(name, 'supporting help-layout', <Answer t={t} source={src} />);
  }
  if (id.startsWith('social-')) {
    const ad = data.ads.find((item) => item.id === id.slice(7));
    if (ad)
      return sheet(
        ad.title + ' · Reel',
        'how social-film-prompt',
        <>
          <p className="comment">{t.ready}</p>
          <Prompt data={data} title={t.oneIdea} value={ad.reel} />
        </>,
      );
  }
  if (id === 'first-plan')
    return sheet(
      t.tryPrompt,
      'how recut-sheet',
      <>
        <p className="comment">{t.planHint}</p>
        <Prompt data={data} value={t.shot} title={t.first}>
          <a className="guidebutton" href="#integrations">
            {t.hubInstall}
          </a>
        </Prompt>
      </>,
    );
  if (id === 'extra-take')
    return sheet(
      t.sequel,
      'how recut-sheet',
      <>
        <div className="recut-rates">
          {['Wan 3', 'HappyWan', 'Seedance 2.5'].map((model, i) => (
            <div key={model}>
              <b>{model}</b>
              <span>{t.amount[i]}</span>
            </div>
          ))}
        </div>
        <p className="comment">{t.priceDate}</p>
        <Prompt data={data} value={t.futureAsk} title={t.future}>
          <a
            className="guidebutton"
            href="https://github.com/MaxVideoAI/examples/blob/main/next-shot.md"
            target="_blank"
            rel="noopener"
          >
            {t.source}
          </a>
        </Prompt>
      </>,
    );
  if (id === 'red-10' || id === 'red-8')
    return sheet(
      'Follow the Red · ' + id.slice(4) + ' s',
      'how recut-sheet',
      <>
        <p className="comment">{t.sourceNote}</p>
        <Prompt data={data} title={t.promptLabel} value={t.choices[id === 'red-10' ? 0 : 1]}>
          <a className="guidebutton" href={data.codex}>
            {t.installCodex}
          </a>
        </Prompt>
      </>,
    );
  if (id === 'reel' || id === 'youtube' || /^request-[0-5]$/.test(id)) {
    const slot = id.startsWith('request-') ? Number(id.slice(-1)) : 1;
    const tool = root.querySelectorAll('[data-pick]')[slot];
    const name = tool?.textContent || t.formats[id === 'reel' ? 1 : 2];
    const active = tool?.getAttribute('aria-selected') === 'true';
    const provided = active ? root.querySelector<HTMLElement>('#actioncopy')?.dataset.copy : null;
    const request = provided || data.tools?.requests[slot] || t.firstEdit;
    return sheet(
      name,
      'how',
      slot === 1 ? (
        <EditBrief data={data} initial={id === 'reel' ? 1 : id === 'youtube' ? 2 : 0} request={request} />
      ) : (
        <>
          <Prompt data={data} title={t.gloss} value={request} />
          {slot === 5 && <p className="comment">{t.credits}</p>}
        </>
      ),
    );
  }
  return null;
}
