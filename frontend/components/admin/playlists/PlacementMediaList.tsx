'use client';

import { useRef, useState } from 'react';
import { type CurationItem } from '@/lib/admin/playlist-curation';

import { PlacementMediaCard } from './PlacementMediaCard';

type Props = {
  items: CurationItem[];
  busy: boolean;
  orderedIds?: string[];
  list?: boolean;
  checked?: ReadonlySet<string>;
  onToggle?: (id: string) => void;
  onMove?: (id: string, position: number) => void;
  onDrop?: (ids: string[], anchor: string, edge: 'before' | 'after') => void;
  onPlaceSelection?: (anchor: string, edge: 'before' | 'after') => void;
  onInsert?: (anchor: string, edge: 'before' | 'after') => void;
  onRemove?: (id: string) => void;
  onExclude?: (id: string) => void;
  canExclude?: (id: string) => boolean;
  canAdd?: (id: string) => boolean;
  onAdd?: (id: string) => void;
  onInspect?: (id: string) => void;
  addLabel?: (id: string) => string;
  removeLabel?: string;
};

export function PlacementMediaList({ items, orderedIds, busy, list = false, checked, onToggle, onMove, onDrop,
  onPlaceSelection, onInsert, onRemove, onExclude, onAdd, onInspect, canAdd, canExclude, addLabel, removeLabel = 'Retirer' }: Props) {
  const allIds = orderedIds ?? items.map(item => item.id);
  const positions = new Map(allIds.map((id, i) => [id, i]));
  const dragged = useRef<string[]>([]);
  const [target, setTarget] = useState<{ id: string; side: 'before' | 'after' } | null>(null);
  const reset = () => { dragged.current = []; setTarget(null); };
  return <ol data-selected-grid={onMove ? '' : undefined} data-mode={list ? 'list' : onMove ? 'grid' : 'candidates'}
    className="placement-grid">
    {items.map(item => {
      const index = positions.get(item.id)!;
      return <li key={item.id} data-curation-item={onMove ? item.id : undefined} data-media-id={item.id}
        data-drop={target?.id === item.id ? target.side : undefined} draggable={Boolean(onMove) && !busy}
        onDragStart={event => {
          if (busy || !onMove) { event.preventDefault(); return; }
          dragged.current = checked?.has(item.id) ? [...checked] : [item.id];
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', item.id);
        }}
        onDragOver={event => {
          if (busy || !onDrop || !dragged.current.length || dragged.current.includes(item.id)) return;
          event.preventDefault();
          const rect = event.currentTarget.getBoundingClientRect();
          const after = list ? event.clientY > rect.top + rect.height / 2 : event.clientX > rect.left + rect.width / 2;
          const side = after ? 'after' : 'before';
          if (target?.id !== item.id || target.side !== side) setTarget({ id: item.id, side });
        }}
        onDrop={event => {
          event.preventDefault();
          if (!busy && dragged.current.length && !dragged.current.includes(item.id)) {
            onDrop?.(dragged.current, item.id, target?.id === item.id ? target.side : 'before');
          }
          reset();
        }}
        onDragEnd={reset}>
        <PlacementMediaCard item={item} index={index} total={allIds.length} busy={busy} checked={checked?.has(item.id)}
          onToggle={onToggle ? () => onToggle(item.id) : undefined}
          onMove={onMove ? position => onMove(item.id, position) : undefined}
          onPlaceSelection={onPlaceSelection && !checked?.has(item.id) ? side => onPlaceSelection(item.id, side) : undefined}
          onInsert={onInsert ? edge => onInsert(item.id, edge) : undefined}
          onRemove={onRemove ? () => onRemove(item.id) : undefined}
          onExclude={onExclude ? () => onExclude(item.id) : undefined}
          onAdd={onAdd ? () => onAdd(item.id) : undefined}
          onInspect={onInspect ? () => onInspect(item.id) : undefined}
          canAdd={canAdd?.(item.id)} canExclude={canExclude?.(item.id)} addLabel={addLabel?.(item.id)} removeLabel={removeLabel} />
      </li>;
    })}
  </ol>;
}
