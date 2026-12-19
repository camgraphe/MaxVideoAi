'use client';

import { useEffect, useRef, useState } from 'react';
import { BookOpen, Wallet, ChevronDown, Clapperboard, Download, Film, AudioLines, Image as Photo, List, Search, X, Scissors, Sparkles, Contact, Plug } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/locales';
import { academyCopy } from '@/lib/academy/copy';
import type { LessonCard } from '../_lib/cards';
import { readerCopy } from '../_lib/reader-copy';
import { findLessons } from '../_lib/search';

const icons = { start: Sparkles, image: Photo, video: Film, edit: Scissors, character: Contact, audio: AudioLines, studio: Clapperboard, connect: Plug, account: Wallet };

type Props = { locale: AppLocale; active: string; items: LessonCard[] };

export function LessonNavigator({ locale, active, items }: Props) {
  const copy = academyCopy[locale];
  const ui = readerCopy[locale];
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const current = items.find(item => item.id === active);
  const { lessons, suggested } = findLessons(items, query, '', copy.groups, []);
  const topics = [...new Set(lessons.map(item => item.group))];
  if (!query.trim() && topics.includes('account')) {
    topics.splice(topics.indexOf('account'), 1);
    topics.splice(1, 0, 'account');
  }
  const searching = Boolean(query.trim());
  const chapters = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = chapters.current;
    if (!list) return;
    if (searching) {
      list.scrollTop = 0;
      return;
    }
    const selected = list.querySelector<HTMLAnchorElement>('[aria-current="page"]');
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
  }, [active, open, searching, query]);

  return (
    <div className="academy-menu" data-open={open}>
      <button type="button" className="academy-toggle" aria-controls="academy-sidebar" aria-expanded={open} onClick={() => setOpen(value => !value)}>
        <List size={18} aria-hidden />{ui.contents}<ChevronDown size={16} aria-hidden />
      </button>
      <noscript><style>{'.academy-sidebar {display:flex!important}.academy-toggle{display:none!important}.academy-sidebar .academy-search{display:none!important}'}</style></noscript>
      <nav id="academy-sidebar" aria-label={ui.browse} className="academy-sidebar">
        <Link prefetch={false} currentLocale={locale} href="/academy" className="academy-book">
          <BookOpen strokeWidth={1.7} size={24} aria-hidden /><em>Academy</em>
        </Link>
        <div className="academy-search" role="search">
          <Search size={16} strokeWidth={1.8} aria-hidden />
          <input ref={input} type="search" value={query} aria-label={copy.search} placeholder={ui.search}
            onChange={event => setQuery(event.target.value)} aria-controls="academy-topics-list" />
          {query && <button type="button" aria-label={copy.clear} onClick={() => { setQuery(''); input.current?.focus(); }}>
            <X size={15} aria-hidden />
          </button>}
        </div>
        <div ref={chapters} className="academy-chapters" id="academy-topics-list">
          {searching && <p role="status">{lessons.length ? (suggested ? copy.suggestions : copy.results) + ' (' + lessons.length + ')' : copy.empty}</p>}
          {topics.map(topic => {
            const Icon = icons[topic];
            return (
              <details key={topic + String(searching)} open={searching || topic === current?.group}>
                <summary><Icon size={17} strokeWidth={1.7} aria-hidden />{copy.groups[topic]}<ChevronDown size={15} aria-hidden /></summary>
                <ul role="list">
                  {lessons.filter(item => item.group === topic).map(item => (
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
        <a className="academy-portable" href={'/academy/download/' + locale + '.md'} download aria-label={copy.download}>
          <Download size={16} aria-hidden />{ui.code}
        </a>
      </nav>
    </div>
  );
}
