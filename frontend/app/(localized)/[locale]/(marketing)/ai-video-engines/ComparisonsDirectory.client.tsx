'use client';

import { useMemo, useState } from 'react';
import { Link } from '@/i18n/navigation';
import { Input } from '@/components/ui/Input';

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
};

export function ComparisonsDirectory({
  entries,
  labels,
  initialCount = 24,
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
  const renderEntry = (entry: ComparisonEntry) => (
    <Link
      key={entry.slug}
      href={{ pathname: '/ai-video-engines/[slug]', params: { slug: entry.slug } }}
      prefetch={false}
      className="group flex min-h-[54px] items-center justify-between gap-3 rounded-[12px] border border-hairline bg-bg px-3 py-2 text-sm text-text-secondary transition hover:border-brand/40 hover:bg-surface-2 hover:text-text-primary"
    >
      <span className="min-w-0 font-semibold leading-snug text-text-primary">{entry.label}</span>
      <span
        aria-hidden
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface text-text-muted transition group-hover:bg-brand group-hover:text-on-brand"
      >
        →
      </span>
    </Link>
  );

  return (
    <div className="rounded-[16px] border border-hairline bg-surface p-4 shadow-card sm:p-5">
      <div className="flex flex-col gap-3 border-b border-hairline pb-4 sm:flex-row sm:items-center sm:justify-between">
        <Input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
          }}
          type="search"
          aria-label={labels.searchPlaceholder}
          placeholder={labels.searchPlaceholder}
          className="h-11 w-full max-w-xl rounded-[12px] bg-bg text-sm"
        />
        <span aria-live="polite" className="shrink-0 text-xs font-semibold uppercase tracking-micro text-text-muted">
          {filtered.length}
        </span>
      </div>

      {visible.length ? (
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map(renderEntry)}
        </div>
      ) : (
        <p className="mt-4 text-sm text-text-secondary">{labels.empty}</p>
      )}

      {remaining.length ? (
        <details className="mt-4">
          <summary className="min-h-[40px] w-fit cursor-pointer rounded-full border border-hairline bg-surface px-5 py-2 text-sm font-semibold text-text-secondary transition hover:border-text-muted hover:text-text-primary">
            {labels.loadMore} ({remaining.length})
          </summary>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {remaining.map(renderEntry)}
          </div>
        </details>
      ) : null}
    </div>
  );
}
