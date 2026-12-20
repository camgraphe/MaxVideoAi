'use client';

import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { ArrowRight, ChevronDown, CircleHelp, BookOpenCheck, ListChecks, Download, PanelLeft, Search, X } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/locales';
import { academyCopy } from '@/lib/academy/copy';
import type { LessonCard } from '../_lib/cards';
import { readerCopy } from '../_lib/reader-copy';
import { documentation, docsResults } from '../_lib/documentation';
import { findLessons } from '../_lib/search';
import { GuideMark } from './GuideMark';

type Props = {
  locale: AppLocale;
  active?: string;
  reference?: 'index' | 'start' | 'safety';
  items: LessonCard[];
  directory?: {
    topic: string;
    questions?: string;
    filter: (event: MouseEvent<HTMLAnchorElement>, group: string) => void;
  };
};

export function LessonNavigator({ locale, active, items, directory, reference }: Props) {
  const copy = academyCopy[locale];
  const ui = readerCopy[locale];
  const docs = documentation[locale];
  const base = locale === 'en' ? '' : '/' + locale;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const current = items.find(item => item.id === active);
  const { lessons, suggested } = query.trim()
    ? findLessons(items, query, '', copy.groups, [])
    : { lessons: items, suggested: false };
  const topics = [...new Set(lessons.map(item => item.group))];
  const searching = Boolean(query.trim());
  const references = docsResults(locale, query);
  const hits = lessons.length + references.length;
  const chapters = useRef<HTMLDivElement>(null);
  const selectedTopic = directory ? directory.topic || 'start' : current?.group;

  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (event.target instanceof Node && !menu.current?.contains(event.target)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setOpen(false);
      toggle.current?.focus({ preventScroll: true });
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  useEffect(() => {
    const list = chapters.current;
    if (!list) return;
    if (searching) {
      list.scrollTop = 0;
      return;
    }
    const selected = list.querySelector<HTMLElement>('[aria-current="page"], [aria-current="true"]');
    if (!selected || !list.clientHeight) return;
    const reveal = () => {
      const area = list.getBoundingClientRect();
      const bounds = selected.getBoundingClientRect();
      // Keep fragment navigation in the article independent of the sidebar.
      if (bounds.bottom > area.bottom || bounds.top < area.top) {
        list.scrollTop += bounds.top - area.top - list.clientHeight / 2;
      }
    };
    reveal();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(reveal);
    watch.observe(list);
    return () => watch.disconnect();
  }, [active, selectedTopic, open, searching, query]);

  return (
    <div ref={menu} className="academy-menu" data-open={open}>
      <button ref={toggle} type="button" className="academy-toggle" aria-controls="academy-sidebar" aria-expanded={open} onClick={() => setOpen(value => !value)}>
        <PanelLeft size={18} aria-hidden />{ui.contents}
        <span>{current ? copy.groups[current.group] : reference ? copy.docs : copy.guide}</span>
        <ChevronDown size={16} aria-hidden />
      </button>
      <noscript><style>{'.academy-menu{position:static!important}.academy-sidebar{display:flex!important;position:static!important}.academy-toggle,.academy-search{display:none!important}'}</style></noscript>
      <nav id="academy-sidebar" aria-label={ui.browse} className="academy-sidebar"
        onClick={event => { if ((event.target as Element).closest('a')) setOpen(false); }}>
        <Link prefetch={false} currentLocale={locale} href="/docs" className="academy-book">
          <GuideMark name="book" />{copy.docs}
        </Link>
        {directory ? (
          <a className="guide-home" href="#academy-results" aria-current={!directory.topic ? 'page' : undefined}
            onClick={event => directory.filter(event, '')}>
            <GuideMark name="overview" />{copy.overview}
          </a>
        ) : (
          <div className="academy-search" role="search">
            <Search size={16} strokeWidth={1.8} aria-hidden />
            <input ref={input} type="search" value={query} aria-label={docs.search} placeholder={ui.search}
              onChange={event => setQuery(event.target.value)} aria-controls="academy-topics-list" />
            {query && <button type="button" aria-label={copy.clear} onClick={() => { setQuery(''); input.current?.focus(); }}>
              <X size={15} aria-hidden />
            </button>}
          </div>
        )}
        <div ref={chapters} className="academy-chapters academy-topics" id="academy-topics-list">
          {searching && <p role="status">{hits ? (suggested && !references.length ? copy.suggestions : copy.results) + ' (' + hits + ')' : copy.empty}</p>}
          {!searching && !directory && <Link prefetch={false} currentLocale={locale} href="/academy" className="docs-link">
            <GuideMark name="overview" />{copy.all}
          </Link>}
          {references.some(item => item.href === '/docs/get-started') && (
            <a href={base + '/docs/get-started'} className="docs-link" aria-current={reference === 'start' ? 'page' : undefined}>
              <BookOpenCheck aria-hidden size={20} />{docs.start}
            </a>
          )}
          {references.some(item => item.href !== '/docs/get-started') && (
            <details className="docs-sections" key={'docs' + searching} open={searching || (reference === 'index' || reference === 'safety')}>
              <summary><ListChecks aria-hidden size={20} />{docs.reference}<ChevronDown size={15} aria-hidden /></summary>
              <div>{references.filter(item => item.href !== '/docs/get-started').map(item => (
                <a key={item.href} href={reference === 'index' && item.href.startsWith('/docs#') ? item.href.slice(5) : base + item.href}
                  aria-current={reference === 'safety' && item.href === '/docs/brand-safety' ? 'page' : undefined}>{item.label}</a>
              ))}</div>
            </details>
          )}
          {topics.map(topic => {
            const group = lessons.filter(item => item.group === topic);
            return (
              <details key={topic + String(searching)} open={searching || topic === selectedTopic}>
                <summary><GuideMark name={topic} />{copy.groups[topic]}<ChevronDown size={15} aria-hidden /></summary>
                {directory && (
                  <a className="guide-filter" href={'#' + topic} aria-current={directory.topic === topic ? 'true' : undefined}
                    onClick={event => directory.filter(event, topic)}>{copy.showGroup}<ArrowRight size={13} aria-hidden /></a>
                )}
                <ul role="list">
                  {group.map(item => (
                    <li key={item.id}>
                      <Link href={{ pathname: '/academy/[slug]', params: { slug: item.slug } }}
                        currentLocale={locale} prefetch={false} aria-current={item.id === active ? 'page' : undefined}>
                        {item.shortTitle}
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </div>
        <div className="guide-tools">
          {directory?.questions && <a className="academy-jump" href="#questions">
            <CircleHelp size={17} aria-hidden />{directory.questions}
          </a>}
          <a className={directory ? 'academy-download' : 'academy-portable'} href={'/academy/download/' + locale + '.md'} type="text/markdown" download aria-label={copy.download}
            data-analytics-event={directory ? 'cta_click' : undefined} data-analytics-cta-name={directory ? 'academy_download_markdown' : undefined}
            data-analytics-cta-location={directory ? 'academy_directory' : undefined}>
            <Download size={16} aria-hidden />{ui.code}
          </a>
        </div>
      </nav>
    </div>
  );
}
