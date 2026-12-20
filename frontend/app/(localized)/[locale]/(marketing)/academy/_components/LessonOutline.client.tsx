'use client';

import { useEffect, useState } from 'react';
import type { AppLocale } from '@/i18n/locales';
import { readerCopy } from '../_lib/reader-copy';
import { Chapter } from './LessonActions.client';

type Props = { locale: AppLocale; headings: string[]; times?: number[]; result?: string; help: string; related?: string; planner: boolean };

export function LessonOutline({ locale, headings, times, result, help, planner, related }: Props) {
  const ui = readerCopy[locale];
  const [selected, setSelected] = useState(-1);

  useEffect(() => {
    const player = document.querySelector<HTMLVideoElement>('#watch video');
    const sections = [...document.querySelectorAll<HTMLElement>('.academy-steps > li')];
    const update = () => {
      if (!player || !times) return;
      const next = times.findIndex(start => start > player.currentTime + 0.015);
      setSelected((next === -1 ? times.length : next) - 2);
    };
    const position = () => {
      if (player && !player.paused) return;
      let current = -1;
      for (let i = 0; i < sections.length; i++) {
        if (sections[i].getBoundingClientRect().top <= window.innerHeight * .42) current = i;
      }
      setSelected(current);
    };
    const openQuestion = () => {
      const hash = window.location.hash;
      if (!hash.startsWith('#help-')) return;
      const question = document.getElementById(hash.slice(1));
      if (!question?.matches('.academy-help details')) return;
      question.setAttribute('open', '');
      question.scrollIntoView({ block: 'start', behavior: 'instant' });
    };
    openQuestion();
    window.addEventListener('hashchange', openQuestion);
    const reader = player?.closest('.academy-reader') ?? sections[0]?.closest('.academy-reader');
    const silenceOthers = (event: Event) => {
      reader?.querySelectorAll<HTMLMediaElement>('audio, video').forEach(item => {
        if (item !== event.target && !item.paused) item.pause();
      });
    };
    reader?.addEventListener('play', silenceOthers, true);
    position();
    window.addEventListener('scroll', position, { passive: true });
    player?.addEventListener('timeupdate', update);
    return () => {
      window.removeEventListener('hashchange', openQuestion);
      reader?.removeEventListener('play', silenceOthers, true);
      window.removeEventListener('scroll', position);
      player?.removeEventListener('timeupdate', update);
    };
  }, [times]);

  return (
    <nav className="academy-outline" aria-label={ui.inLesson}>
      <h2>{ui.inLesson}</h2>
      <ol role="list">
        {headings.map((title, index) => (
          <li key={title} data-current={selected === index || undefined}>
            <a href={'#step-' + (index + 1)} aria-current={selected === index ? 'location' : undefined}>
              <span>{String(index + 1).padStart(2, '0')}</span>{title}
            </a>
            {times && times[index + 1] !== undefined ? <Chapter time={times[index + 1]} locale={locale} title={title} /> : null}
          </li>
        ))}
      </ol>
      {times?.[headings.length + 1] !== undefined && (
        <div className="academy-play-result" data-current={selected === headings.length || undefined}>
          <span>{result ?? ui.result}</span>
          <Chapter time={times[headings.length + 1]} locale={locale} title={result ?? ui.result} />
        </div>
      )}
      <div className="academy-outline-links">
        {planner && <a href="#planner">{{ en: 'Shot calculator', es: 'Calculadora de planos', fr: 'Calculateur de plans' }[locale]}</a>}
        <a href="#troubleshooting">{help}</a>
        {related && <a href="#related-guides">{related}</a>}
      </div>
    </nav>
  );
}
