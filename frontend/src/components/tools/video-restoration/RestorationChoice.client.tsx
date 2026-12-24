'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import type { RestorationGuide } from './restoration-guide';
import styles from './restoration.module.css';

type Props = Pick<RestorationGuide, 'intro' | 'open' | 'art' | 'headline' | 'actions'>;

export function RestorationChoice({ intro, open, art, headline, actions }: Props) {
  const [selected, setSelected] = useState(0);
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const active = actions[selected];

  useEffect(() => {
    const sync = () => setSelected(Math.max(0, actions.findIndex(action => '#' + action.id === window.location.hash)));
    sync();
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, [actions]);

  function select(index: number) {
    setSelected(index);
    window.history.replaceState(window.history.state, '', '#' + actions[index].id);
  }

  return <section className={styles.choice}>
    <div className={styles.selector}>
      <h1>{headline}</h1>
      <p>{intro}</p>
      <div role="group" aria-label={intro} className={styles.options}>
        {actions.map((action, index) => (
          <button type="button" key={action.id} aria-pressed={selected === index} aria-controls="repair-preview"
            ref={node => { buttons.current[index] = node; }}
            onClick={() => select(index)} onKeyDown={event => {
              const step = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1
                : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 0;
              if (!step) return;
              event.preventDefault();
              const next = (index + step + actions.length) % actions.length;
              buttons.current[next]?.focus();
              select(next);
            }}>
            <span aria-hidden>{String(index + 1).padStart(2, '0')}</span>
            {action.symptom}<ChevronRight size={19} aria-hidden />
          </button>
        ))}
      </div>
    </div>
    <div id="repair-preview" className={styles.preview}>
      <div className={styles.still}>
        <Image key={active.id} src={active.src} alt={active.alt} fill fetchPriority="high" loading="eager"
          sizes="(max-width: 760px) 100vw, (max-width: 1380px) 57vw, 760px" />
        <span>{art}</span>
      </div>
      <div className={styles.verdict} aria-live="polite" aria-atomic="true">
        <h2>{active.title}</h2><p>{active.diagnosis}</p>
      </div>
      <Link href={active.href} prefetch={false} aria-label={open + ' · ' + active.title}
        data-analytics-event="tool_cta_click" data-analytics-tool-name={active.id}
        data-analytics-tool-surface="public" data-analytics-cta-location="hero">
        {open}<ArrowUpRight size={18} aria-hidden />
      </Link>
    </div>
  </section>;
}
