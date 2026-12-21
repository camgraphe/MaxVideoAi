'use client';

import { useMemo, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { DirectoryRow, type DirectoryBrands } from './_components/DirectoryRow';

type ComparisonEntry = {
  slug: string;
  label: string;
};

type ComparisonsDirectoryProps = {
  entries: ComparisonEntry[];
  labels: {
    searchPlaceholder: string;
    loadMore: string;
    empty: string;
  };
  initialCount?: number;
  title: string;
  brands?: DirectoryBrands;
};

export function ComparisonsDirectory({
  entries,
  labels,
  initialCount = 24,
  title,
  brands,
}: ComparisonsDirectoryProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).map(word => word.replace(/[^a-z0-9]/g, '')).filter(Boolean);
    if (!words.length) return entries;
    return entries.filter(entry => {
      const names = entry.label.toLowerCase().replace(/[^a-z0-9]/g, '');
      return words.every(word => names.includes(word));
    });
  }, [entries, query]);

  const visible = filtered.slice(0, initialCount);
  const remaining = filtered.slice(initialCount);
  return (
    <div className="hub-directory">
      <header>
        <h2 className="text-2xl font-semibold text-text-primary sm:text-3xl">{title}<span aria-live="polite">{filtered.length}</span></h2>
        <label>
          <Search size={19} aria-hidden />
          <input type="search" value={query} onChange={event => setQuery(event.target.value)}
            placeholder={labels.searchPlaceholder} aria-label={labels.searchPlaceholder} />
        </label>
      </header>
      {visible.length ? (
        <div className="hub-matches">
          {visible.map(entry => <DirectoryRow key={entry.slug} entry={entry} brands={brands} />)}
        </div>
      ) : <p role="status">{labels.empty}</p>}
      {remaining.length > 0 && (
        <details className="hub-directory-more" key={query}>
          <summary>{labels.loadMore} ({remaining.length})<ChevronDown aria-hidden size={18} /></summary>
          <div className="hub-matches">
            {remaining.map(entry => <DirectoryRow key={entry.slug} entry={entry} />)}
          </div>
        </details>
      )}
    </div>
  );
}
