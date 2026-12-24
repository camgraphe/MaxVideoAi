'use client';
import { useId, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import Link from 'next/link';
import type { ToolMediaKind } from '@/lib/toolbox/catalogue';
import { ToolDirectoryGrid } from './ToolDirectoryGrid';
import { directoryCopy, toolDirectory, toolLanguage, toolSections } from './tool-directory';
import { toolboxCopy } from './toolbox-copy';
import styles from './tools-catalogue.module.css';

export function ToolboxCatalogue({ locale, mediaKind, onSelect }: {
  locale: string; mediaKind?: ToolMediaKind; onSelect?: (id: string, kind?: ToolMediaKind) => void;
}) {
  const [filter, setFilter] = useState<ToolMediaKind | 'all'>(mediaKind ?? 'all');
  const [search, setSearch] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const copy = toolboxCopy(toolLanguage(locale));
  const labels = directoryCopy(locale);
  const id = useId();
  const items = toolDirectory(locale, filter, search);
  function clear(all = false) {
    setSearch('');
    if (all) setFilter('all');
    input.current?.focus();
  }
  return <div className={styles.catalogue}>
    <header className={styles.heading}>
      <h1>{copy.workspace}</h1>
      <div className={styles.search}>
        <Search aria-hidden="true" size={17} />
        <input ref={input} type="search" value={search} maxLength={100} onChange={event => setSearch(event.currentTarget.value)}
          aria-label={labels.search} placeholder={labels.search} onKeyDown={event => { if (event.key === 'Escape') clear(); }} />
        {search && <button type="button" aria-label={labels.clear} onClick={() => clear()}><X size={17} aria-hidden="true" /></button>}
      </div>
      <div className={styles.filters} role="group" aria-label={copy.filtersLabel}>
        {(['all', 'image', 'video', 'audio'] as const).map(kind => <button type="button" key={kind}
          aria-pressed={filter === kind} onClick={() => setFilter(kind)}>{copy[kind]}</button>)}
      </div>
    </header>
    <div className="sr-only" role="status">{items.length} {items.length === 1 ? copy.resultCountSingular : copy.results}</div>
    {toolSections.map(section => {
      const rows = items.filter(item => item.section === section);
      if (!rows.length) return null;
      const titleId = id + '-' + section;
      return <section className={styles.section} key={section} aria-labelledby={titleId}>
        <h2 id={titleId}>{labels[section]}</h2>
        <ToolDirectoryGrid items={rows} section={section} onSelect={onSelect} opening={items[0] === rows[0]} />
      </section>;
    })}
    {!items.length && <div className={styles.blank}><p>{labels.empty}</p>
      <button type="button" onClick={() => clear(true)}>{labels.reset}</button></div>}
    {filter === 'audio' && !search && <div className={styles.blank}>
      <p>{copy.audioHint}</p><Link href="/app/audio" prefetch={false}>{copy.audioOpen}</Link>
    </div>}
  </div>;
}
