'use client';

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { ArrowRight, CirclePlay, Play, Search, X } from 'lucide-react';
import Image from 'next/image';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/locales';
import { academyCopy, clock } from '@/lib/academy/copy';
import type { LessonCard } from '../_lib/cards';
import { findLessons, type DirectoryQuestion } from '../_lib/search';
import { LessonNavigator } from './LessonNavigator.client';
import { GuideMark } from './GuideMark';

const photoWalkthrough = {
  en: ['In Video, select Create and choose a model that supports photos.', 'Add your photo under References and describe the movement.', 'Check the duration and price, then click Generate.'],
  fr: ['Dans Vidéo, sélectionnez Créer et choisissez un modèle qui accepte les photos.', 'Ajoutez votre photo dans Références et décrivez le mouvement.', 'Vérifiez la durée et le prix, puis cliquez sur Générer.'],
  es: ['En Vídeo, selecciona Crear y elige un modelo que admita fotos.', 'Añade la foto en Referencias y describe el movimiento.', 'Comprueba la duración y el precio y pulsa Generar.'],
};

function GuideRow({ item, locale }: { item: LessonCard; locale: AppLocale }) {
  return (
    <li>
      <Link prefetch={false} currentLocale={locale} className="academy-card"
        href={{ pathname: '/academy/[slug]', params: { slug: item.slug } }}>
        <span>{item.shortTitle}</span>
        {item.duration ? <small><CirclePlay aria-hidden size={15} />{clock(Math.round(item.duration))}</small> : <ArrowRight size={15} aria-hidden />}
      </Link>
    </li>
  );
}

type Props = {
  locale: AppLocale;
  lessons: LessonCard[];
  featuredId: string;
  questionsLabel?: string;
  questions?: DirectoryQuestion[];
  children?: ReactNode;
};

export function AcademyIndex({ locale, lessons, featuredId, questionsLabel, questions = [], children }: Props) {
  const copy = academyCopy[locale];
  const featured = lessons.find(lesson => lesson.id === featuredId) ?? lessons[0];
  const topics = [...new Set(lessons.map(lesson => lesson.group))];
  const field = useRef<HTMLInputElement>(null);
  const header = useRef<HTMLElement>(null);
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState('');
  const { lessons: matches, question, suggested } = findLessons(lessons, query, topic, copy.groups, questions);
  const heading = question
    ? (locale === 'fr' ? question.question.replace(/ \?$/, '\u202f?') : question.question)
    : suggested ? copy.suggestions : '';

  useEffect(() => {
    function restoreTopic() {
      const current = window.location.hash.slice(1);
      // A question permalink must keep its surrounding search results intact.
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
      if (active) header.current?.scrollIntoView({ block: 'start' });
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
    const url = window.location.pathname + window.location.search + (group ? '#' + group : '');
    if (url !== window.location.pathname + window.location.search + window.location.hash) {
      window.history.pushState(null, '', url);
    }
  }
  function filter(event: MouseEvent<HTMLAnchorElement>, group: string) {
    if (event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    select(group);
    setQuery('');
    header.current?.scrollIntoView({ block: 'start' });
  }

  const overview = !topic && !query.trim();
  return (
    <div className="guide-directory">
      <LessonNavigator locale={locale} items={lessons} directory={{ topic, filter, questions: questionsLabel }} />
      <div className="guide-body">
        <header className="academy-header" ref={header}>
          <h1>{copy.heading}</h1>
          <p>{copy.intro}</p>
          <div className="academy-search" role="search">
            <Search size={20} strokeWidth={1.8} aria-hidden />
            <input ref={field} type="search" value={query} aria-label={copy.search} placeholder={copy.searchExample}
              onChange={event => setQuery(event.target.value)} aria-controls="academy-results" />
            {query ? <button type="button" aria-label={copy.clear} onClick={() => { setQuery(''); field.current?.focus(); }}>
              <X size={20} aria-hidden />
            </button> : null}
          </div>
          <noscript><style>{'.academy-search {display:none!important}'}</style></noscript>
        </header>
        {overview && (
          <section className="guide-start" aria-labelledby="guide-start-title">
            <div>
              <h2 id="guide-start-title">{featured.shortTitle}</h2>
              {featured.id === '12' && <ol>{photoWalkthrough[locale].map(step => <li key={step}>{step}</li>)}</ol>}
              <Link className="guide-start-link" currentLocale={locale} prefetch={false}
                href={{ pathname: '/academy/[slug]', params: { slug: featured.slug } }}>
                {copy.openGuide}<ArrowRight size={16} aria-hidden />
              </Link>
            </div>
            <Link prefetch={false} currentLocale={locale} className="academy-feature" aria-label={featured.title}
              href={{ pathname: '/academy/[slug]', params: { slug: featured.slug } }}>
              <span className="academy-still">
                <Image priority width={1280} height={720} src={featured.poster} sizes="(max-width: 700px) 96vw, 380px" alt="" aria-hidden="true" />
                {featured.duration && <>
                  <span className="academy-play"><Play size={16} fill="currentColor" aria-hidden /></span>
                  <span className="academy-duration">{clock(Math.round(featured.duration))}</span>
                </>}
              </span>
            </Link>
          </section>
        )}
        <div id="academy-results" data-overview={overview}>
          <div className="guide-results-title">
            <h2>{overview ? copy.all : copy.results}<span>{matches.length}</span></h2>
            {!overview && <button type="button" onClick={() => { select(''); setQuery(''); field.current?.focus(); }}>
              {copy.all}<X size={15} aria-hidden />
            </button>}
          </div>
          <span className="sr-only" role="status">{heading || copy.results} · {matches.length}</span>
          {!matches.length ? <p className="academy-empty">{copy.empty}</p> : null}
          {heading ? (
            <section className="academy-block" aria-labelledby="academy-match">
              <h3 id="academy-match">{heading}</h3>
              {question && <p className="academy-answer">{question.answer}</p>}
              <ol className="academy-shelf">
                {matches.map(item => <GuideRow key={item.id} item={item} locale={locale} />)}
              </ol>
            </section>
          ) : topics.map(group => {
            const entries = matches.filter(lesson => lesson.group === group);
            return entries.length ? (
              <section id={group} key={group} className="academy-block" aria-labelledby={`topic-${group}`}>
                <h3 id={`topic-${group}`}><GuideMark name={group} />{copy.groups[group]}</h3>
                <ul className="academy-shelf">
                  {entries.map(item => <GuideRow key={item.id} item={item} locale={locale} />)}
                </ul>
              </section>
            ) : null;
          })}
        </div>
        {children}
      </div>
    </div>
  );
}
