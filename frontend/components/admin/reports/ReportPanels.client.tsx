'use client';

import Link from 'next/link';
import { useId, useSyncExternalStore, type ComponentProps, type ReactNode } from 'react';

type Panel = { id: string; label: string; count?: number; content: ReactNode };
function subscribe(notify: () => void) {
  window.addEventListener('hashchange',notify);
  window.addEventListener('popstate',notify);
  return () => {
    window.removeEventListener('hashchange',notify);
    window.removeEventListener('popstate',notify);
  };
}
const snapshot = () => window.location.hash.slice(1);
const server = () => '';

/** Period and scope changes should keep the selected tab. */
export function ReportLink({href,...props}:Omit<ComponentProps<typeof Link>,'href'> & {href:string}) {
  const hash = useSyncExternalStore(subscribe,snapshot,server);
  const target = /^[a-z0-9-]{1,48}$/i.test(hash) && !href.includes('#') ? href+'#'+hash : href;
  return <Link prefetch={false} scroll={false} {...props} href={target}/>;
}

/** Section anchors survive back, reload and a router refresh without serializing filters to local storage. */
export function ReportPanels({ panels, label, initial, extra }: {
  panels: Panel[]; label: string; initial?: string; extra?: ReactNode;
}) {
  const instance = useId();
  const hash = useSyncExternalStore(subscribe,snapshot,server);
  const active = panels.find(item => item.id === hash) ?? panels.find(item => item.id === initial) ?? panels[0];
  const choose = (id: string) => {
    if (active.id === id) return;
    window.history.replaceState(null, '', '#'+id);
    window.dispatchEvent(new Event('hashchange'));
  };
  if (!active) return null;
  return <section className="ar-tabs">
    <header>
      <div role="tablist" aria-label={label}>{panels.map(({id,label,count},index) => <button
        key={id} type="button" role="tab" id={instance+'-tab-'+id} aria-controls={instance+'-panel-'+id}
        aria-selected={active.id === id} tabIndex={active.id === id ? 0 : -1}
        onClick={() => choose(id)} onKeyDown={event => {
          const keys: Record<string, number> = { ArrowLeft: index-1, ArrowRight:index+1, Home:0, End:panels.length-1 };
          if (!Object.hasOwn(keys,event.key)) return;
          event.preventDefault();
          const item = panels[(panels.length+keys[event.key])%panels.length];
          choose(item.id);
          document.getElementById(instance+'-tab-'+item.id)?.focus();
        }}>
        {label}{count != null && count > 0 ? <small>{count.toLocaleString('fr-FR')}</small> : null}
      </button>)}</div>
      {extra}
    </header>
    {panels.map(({id,content}) => <div key={id} role="tabpanel" tabIndex={0} id={instance+'-panel-'+id}
      aria-labelledby={instance+'-tab-'+id} hidden={active.id !== id}>
      {content}
    </div>)}
  </section>;
}
