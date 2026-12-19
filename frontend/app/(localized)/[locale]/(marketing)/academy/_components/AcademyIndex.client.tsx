'use client';

import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { ArrowDown, ArrowRight, Download, Play, Search, X } from 'lucide-react';
import Image from 'next/image';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/locales';
import { academyCopy } from '@/lib/academy/copy';
import type { LessonCard } from '../_lib/cards';
import { findLessons, type DirectoryQuestion } from '../_lib/search';
import { Card } from './Card';

type Props = {
  locale: AppLocale;
  lessons: LessonCard[];
  featuredId: string;
  questionsLabel?: string;
  questions?: DirectoryQuestion[];
};

export function AcademyIndex({ locale, lessons, featuredId, questionsLabel, questions = [] }: Props) {
  const copy = academyCopy[locale];
  const featured = lessons.find(lesson => lesson.id === featuredId) ?? lessons[0];
  const topics = [...new Set(lessons.map(lesson => lesson.group))];
  const field = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState('');
  const { lessons: matches, question, suggested } = findLessons(lessons, query, topic, copy.groups, questions);
  const heading = question
    ? (locale === 'fr' ? question.question.replace(/ \?$/, '\u202f?') : question.question)
    : suggested ? copy.suggestions : '';

  useEffect(() => {
    function restoreTopic() {
      const current = window.location.hash.slice(1);
      // Jump within the current results. Resetting the filter here inserts cards
      // above the fragment after the browser has already scrolled to it.
      if (current.startsWith('answer-')) {
        const answer = document.getElementById(current);
        if (answer?.matches('#questions details')) {
          answer.setAttribute('open', '');
          answer.scrollIntoView({ block: 'start' });
          return;
        }
      }
      if (current === 'questions') {
        // A reload can restore the old scroll offset from a much shorter list.
        document.getElementById(current)?.scrollIntoView({ block: 'start' });
        return;
      }
      const active = lessons.some(lesson => lesson.group === current) ? current : '';
      setTopic(active);
      if (active) document.querySelector<HTMLElement>(`.academy-topics a[href="#${active}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    restoreTopic();
    window.addEventListener('hashchange', restoreTopic);
    window.addEventListener('popstate', restoreTopic);
    return () => {
      window.removeEventListener('hashchange', restoreTopic);
      window.removeEventListener('popstate', restoreTopic);
    };
  }, [lessons]);

  function select(group: string) {
    setTopic(group);
    window.history.replaceState(null, '', group ? `#${group}` : window.location.pathname + window.location.search);
  }
  function filter(event: MouseEvent<HTMLAnchorElement>, group: string) {
    if (event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    select(group);
    event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  return (
    <>
      <header className="academy-header" data-searching={query.trim() ? 'true' : undefined}>
        <div className="academy-welcome">
          <h1>MaxVideoAI <em>Academy</em></h1>
          <p>{copy.intro}</p>
          <div className="academy-search" role="search">
            <Search size={22} strokeWidth={1.7} aria-hidden />
            <input ref={field} type="search" value={query} aria-label={copy.search} placeholder={copy.search}
              onChange={event => setQuery(event.target.value)} aria-controls="academy-results" />
            {query ? <button type="button" aria-label={copy.clear} onClick={() => { setQuery(''); field.current?.focus(); }}>
              <X size={20} aria-hidden />
            </button> : null}
          </div>
          <div className="academy-quick-links">
            <a className="academy-download" href={'/academy/download/' + locale + '.md'} type="text/markdown" download
              data-analytics-event="cta_click" data-analytics-cta-name="academy_download_markdown"
              data-analytics-cta-location="academy_directory">
              <Download size={16} aria-hidden />{copy.download}
            </a>
            {questionsLabel ? (
              <a className="academy-jump" href="#questions">
                <ArrowDown size={16} aria-hidden />{questionsLabel}
              </a>
            ) : null}
          </div>
          <noscript><style>{'.academy-search {display:none!important}'}</style></noscript>
        </div>
        <Link prefetch={false} currentLocale={locale} className="academy-feature"
          href={{ pathname: '/academy/[slug]', params: { slug: featured.slug } }}>
          <span className="academy-still">
            <Image priority width={1280} height={720} src={featured.poster} sizes="(max-width: 760px) 100vw, 720px" alt="" />
            {featured.duration ? <span className="academy-play"><Play size={22} fill="currentColor" aria-hidden /></span> : null}
          </span>
          <span className="academy-film-label">
            <small>{featured.id} / {copy.groups[featured.group]}</small>
            <span>{featured.title}</span>
            <ArrowRight size={22} strokeWidth={1.6} aria-hidden />
          </span>
        </Link>
      </header>
      <nav className="academy-topics" aria-label={copy.topics}>
        <a href="#academy-results" aria-current={!topic ? 'true' : undefined} onClick={event => filter(event, '')}>
          {copy.all} <span>{lessons.length}</span>
        </a>
        {topics.map(group => <a key={group} href={`#${group}`} aria-current={topic === group ? 'true' : undefined}
          onClick={event => filter(event, group)}>{copy.groups[group]}</a>)}
      </nav>
      <div id="academy-results">
        <span className="sr-only" role="status">{heading || copy.results} · {matches.length}</span>
        {!matches.length ? (
          <div className="academy-empty">
            <p>{copy.empty}</p>
            <button type="button" onClick={() => { select(''); setQuery(''); field.current?.focus(); }}>{copy.reset}</button>
          </div>
        ) : null}
        {heading ? (
          <section className="academy-block" aria-labelledby="academy-match">
            <h2 id="academy-match">{heading}</h2>
            {question && <p className="academy-answer">{question.answer}</p>}
            <ol className="academy-shelf">
              {matches.map(item => <li key={item.id}><Card item={item} locale={locale} /></li>)}
            </ol>
          </section>
        ) : topics.map(group => {
          const entries = matches.filter(lesson => lesson.group === group);
          return entries.length ? (
            <section id={group} key={group} className="academy-block" aria-labelledby={`topic-${group}`}>
              <h2 id={`topic-${group}`}>{copy.groups[group]}</h2>
              <ul className="academy-shelf">
                {entries.map(item => <li key={item.id}><Card item={item} locale={locale} /></li>)}
              </ul>
            </section>
          ) : null;
        })}
      </div>
    </>
  );
}
