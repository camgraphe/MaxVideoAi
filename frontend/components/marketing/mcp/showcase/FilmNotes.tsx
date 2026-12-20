import { ChevronLeft, ChevronRight, Copy } from 'lucide-react';
import type { ReactNode } from 'react';
import { McpDirectoryInstallLink } from '../McpDirectoryInstallLink.client';
import type { ViewerData } from './Showcase';

export const chapterTimes = [0, 13.58, 35.6, 58.08, 76.67, 89.79, 101.08, 108.54];

export function filmName(data: ViewerData, id: string) {
  if (id === 'wind') return 'A Little Wind · HappyWan';
  if (id === 'rose-vertical') return 'Let Them Hear It · 9:16';
  const titles = data.film.titles;
  if (id === 'match' || !Object.hasOwn(titles, id)) return null;
  return titles[id as keyof typeof titles];
}

export function Install({ data }: { data: ViewerData }) {
  return (
    <McpDirectoryInstallLink href={data.installHref} client="chatgpt" locale={data.locale} className="install">
      {data.install}
    </McpDirectoryInstallLink>
  );
}

export function Prompt({
  data,
  value,
  title,
  children,
}: {
  data: ViewerData;
  value: string;
  title?: string;
  children?: ReactNode;
}) {
  return (
    <>
      <div className="film-cost">
        <h3>{title || data.film.promptsLabel}</h3>
        <p>{value}</p>
      </div>
      <div className="toolsbar">
        <button type="button" className="tool-copy" data-copy={value}>
          <Copy size={20} aria-hidden="true" />
          {data.film.copy}
        </button>
        {children ?? <Install data={data} />}
      </div>
    </>
  );
}

export function FilmNotes({ id, data }: { id: string; data: ViewerData }) {
  const { ads, film: t, fizz } = data;
  const vertical = id === 'rose-vertical';
  const index = ads.findIndex((ad) => ad.id === (vertical ? 'rose' : id));
  const ad = ads[index];

  if (ad) {
    const step = (direction: number) => {
      const next = ads[(index + ads.length + direction) % ads.length];
      const label = (direction === 1 ? t.next : t.prev) + ' · ' + next.title;
      return (
        <button data-film={next.id} title={label} aria-label={label}>
          {direction === 1 ? <ChevronRight /> : <ChevronLeft />}
        </button>
      );
    };
    return (
      <>
        {ad.id === 'rose' && (
          <div className="format-screenformat" role="group" aria-label={t.switchTo}>
            <button data-screenformat="rose" aria-pressed={!vertical} aria-label={t.viewH}>
              16:9
            </button>
            <button data-screenformat="rose-vertical" aria-pressed={vertical} aria-label={t.viewV}>
              Reel · 9:16
            </button>
          </div>
        )}
        <div className="recap">
          <strong>
            {ad.duration} · {ad.count} · {ad.price}
          </strong>
          <div className="shotnav">
            {step(-1)}
            {step(1)}
          </div>
        </div>
        <p className="provenance">{vertical ? t.creditR : t.used}</p>
        <p className="comment">{ad.story}</p>
        <Prompt data={data} value={ad.prompt} />
        <button className="ad-adapt" data-advert={ad.id}>
          {t.makeAd}
          <ChevronRight aria-hidden="true" />
        </button>
        <p className="footnote">{t.receipt}</p>
      </>
    );
  }
  if (id === 'music')
    return (
      <>
        <div className="recap">
          <strong>Keep It Down · 0:30</strong>
        </div>
        <p className="comment">{t.musicNote}</p>
        <p className="provenance">{t.price}</p>
        <Prompt data={data} value={t.musicPrompt} />
      </>
    );
  if (id === 'one')
    return (
      <>
        <p className="comment">{t.origin}</p>
        <div className="costline">
          <span>{t.sceneCost}</span>
          <button data-prompt="">{t.prompt}</button>
        </div>
        <div className="toolsbar">
          <Install data={data} />
        </div>
      </>
    );
  if (id === 'gala')
    return (
      <>
        <div className="recap">
          <strong>{t.collab} · 1:23</strong>
        </div>
        <p className="comment">{t.caption}</p>
        <div className="toolsbar">
          <a href={data.compare} className="guidebutton">
            {t.galaLink}
          </a>
          <Install data={data} />
        </div>
      </>
    );
  if (id === 'fizz')
    return (
      <>
        <div className="recap">
          <strong>{t.fizzStamp}</strong>
        </div>
        <div className="chapters" role="group" aria-label={t.chapterLabel}>
          {chapterTimes.map((time, i) => (
            <button key={time} data-chapter={i}>
              <time>
                {Math.floor(time / 60)}:{String(Math.floor(time % 60)).padStart(2, '0')}
              </time>
              {t.chapters[i]}
            </button>
          ))}
        </div>
        <p className="comment">
          {fizz.intro}
          <strong>{fizz.plugin}</strong>
          {fizz.use}
        </p>
        <p className="breakdown">{t.fizzRoles}</p>
        <p className="breakdown">{t.split}</p>
        <div className="toolsbar">
          <a className="guidebutton" href={fizz.article}>
            {fizz.read}
          </a>
          <button className="tool-copy" data-copy={t.brief}>
            <Copy size={20} aria-hidden="true" />
            {t.copy}
          </button>
        </div>
      </>
    );
  if (id === 'wind')
    return (
      <>
        <p className="comment">{t.single}</p>
        <div className="toolsbar">
          <button className="guidebutton" data-film="dress">
            {t.labels[13]}
          </button>
          <Install data={data} />
        </div>
      </>
    );
  return (
    <>
      <p className="comment">{t.lessonNotes[id === '36' ? 0 : 1]}</p>
      <Prompt data={data} value={id === '36' ? t.checkAsk : t.starter} />
    </>
  );
}
