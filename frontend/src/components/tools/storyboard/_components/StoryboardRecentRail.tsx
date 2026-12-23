/* eslint-disable @next/next/no-img-element */
'use client';

import { useState } from 'react';
import { ImageIcon, MessageSquare, Search } from 'lucide-react';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import type { StoryboardRecentOutput } from '../_hooks/useStoryboardRecentOutputs';
import s from './storyboard-desk.module.css';

type Props = {
  activeOutputId: string | null;
  copy: StoryboardCopy;
  locale: string;
  loading: boolean;
  outputs: StoryboardRecentOutput[];
  onSelect: (output: StoryboardRecentOutput) => void;
  nameFor: (id: string) => string | undefined;
};

const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase().trim();

export function StoryboardRecentRail({ locale, activeOutputId, copy, loading, outputs, nameFor, onSelect }: Props) {
  const [filter, setFilter] = useState('');
  const query = normalize(filter);
  const items = outputs.flatMap(output => {
    const board = output.storyboard;
    const label = copy.boardLabel + ' ' + (board?.sequence?.number ?? 1);
    const name = (nameFor(output.jobId || output.url) ?? board?.script?.name)?.trim() || board?.subject?.trim() || label;
    if (query && !normalize([name, label, board?.subject, board?.action].join(' ')).includes(query)) return [];
    return [{ output, name, label }];
  });
  return <div className={s.library} aria-busy={loading}>
    <div className={s.heading}>
      <strong>{copy.recentTitle}</strong>
      {outputs.length > 6 ? <label className={s.filter}>
        <Search size={16} aria-hidden />
        <input type="search" aria-label={copy.searchBoards} placeholder={copy.searchBoards}
          value={filter} onChange={event => setFilter(event.currentTarget.value)} />
      </label> : Boolean(outputs.length) && <span>{copy.recentHint}</span>}
    </div>
    <div className={s.archive}>
      {items.map(({ output, label, name }) => {
        const board = output.storyboard;
        const thumbUrl = output.thumbUrl ?? output.previewUrl ?? output.url;
        return (
          <button key={output.id} aria-pressed={activeOutputId === output.id} type="button"
            onClick={() => onSelect(output)}>
            <img src={thumbUrl} alt="" loading="lazy" />
            <strong title={name}>{name}</strong>
            <span>{label}
              {board?.durationSec && <> · {board.durationSec} s</>}
              {board?.sequence?.revisesJobId && <> · {copy.revisionLabel}</>}
              {board?.soundByShot?.some(Boolean) && <MessageSquare size={13} aria-label={copy.dialogueSound} />}
            </span>
            <small>{formatRecentLabel(output.createdAt, copy.recentItemFallback, locale)}</small>
          </button>
        );
      })}
      {loading && Array.from({ length: 3 }, (_, i) => <div key={i} className="motion-safe:animate-pulse" aria-hidden />)}
    </div>
    {!loading && !items.length && <p className={s.help} role="status">
      <ImageIcon className="mr-2 inline-block" size={16}/>{outputs.length ? copy.noBoardsFound : copy.recentEmpty}
    </p>}
  </div>;
}

function formatRecentLabel(createdAt: string | null, fallback: string, locale: string) {
  if (!createdAt) return fallback;
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat(locale, {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(date);
}
