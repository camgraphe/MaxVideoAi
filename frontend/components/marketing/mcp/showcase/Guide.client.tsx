'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { X } from 'lucide-react';
import { PublicVideoPlayer } from '@/components/media/PublicVideoPlayer.client';
import type { ViewerData } from './Showcase';
import { panelFor, type Panel } from './GuidePanels';
import { posterFor, sourceFor, Tracks } from './media';
import { whenNear } from './when-near';
import { attachNavigation } from './navigation';
import { attachWorkbench } from './workbench';
import { attachMovieControls } from './movie-controls';

export function Guide({
  data,
  account,
  manual,
  children,
}: {
  data: ViewerData;
  account?: ReactNode;
  manual?: ReactNode;
  children: ReactNode;
}) {
  const mount = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<Panel | null>(null);
  useEffect(() => {
    const root = mount.current!;
    const lifetime = new AbortController();
    const dialog = root.querySelector<HTMLDialogElement>('#film')!;
    const panel = (id: string) => panelFor(data, root, id, account, manual);
    const render = (next: Panel | null) => flushSync(() => setActive(next));
    const controls = attachMovieControls(root, dialog, data, lifetime.signal, panel, render);
    const workbench = data.tools ? attachWorkbench(root, data, lifetime.signal, controls.show) : null;
    if (!data.hub) {
      const ideas = root.querySelector<HTMLElement>('.promptroom');
      if (ideas) whenNear(ideas, lifetime.signal, () => ideas.classList.add('near'), 400);

      // Give the mobile backdrop the first transfer. Warm both setup covers
      // as soon as the page loads, even if the visitor hasn't scrolled yet.
      const setup = root.querySelector<HTMLElement>('.kickoff');
      if (setup) {
        const showCovers = () => setup.classList.add('covers-ready');
        if (document.readyState === 'complete') showCovers();
        else {
          window.addEventListener('load', showCovers, { once: true, signal: lifetime.signal });
          whenNear(setup, lifetime.signal, showCovers, 0);
        }
      }
    }
    attachNavigation(root, data, lifetime.signal, controls, workbench);
    root.classList.add('ready');
    return () => {
      lifetime.abort();
      root.classList.remove('ready');
      dialog.close();
    };
  }, [data, account, manual]);
  const toast = <div className="toast" role="status" aria-live="polite" />;
  return (
    <div ref={mount} className={'videoGuide ' + (data.hub ? 'mcpGuide' : 'pluginGuide')} lang={data.locale}>
      {children}
      <dialog id="film" aria-labelledby="modalttl" className={active?.style}>
        <div className="bar">
          <strong id="modalttl">{active?.title}</strong>
          <button className="close" type="button" aria-label={data.film.close}>
            <X size={24} aria-hidden="true" />
          </button>
        </div>
        <div id="scrollbox">
          {active?.movie && (
            <PublicVideoPlayer
              key={active.movie}
              src={sourceFor(active.movie)}
              surface={active.movie === '36' ? 'academy' : 'comparison'}
              crossOrigin={active.movie === '36' ? 'anonymous' : undefined}
              title={active.title}
              poster={posterFor(active.movie)}
              locale={data.locale}
            >
              <Tracks id={active.movie} locale={data.locale} />
            </PublicVideoPlayer>
          )}
          <div className="filmfoot" key={'notes-' + active?.id}>
            {active ? (
              active.content
            ) : (
              <>
                {account}
                {manual}
              </>
            )}
          </div>
        </div>
        {toast}
      </dialog>
      {toast}
    </div>
  );
}
