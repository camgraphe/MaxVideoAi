'use client';

import Image from 'next/image';
import { useState } from 'react';
import { ArrowUpToLine, Check, Ellipsis, GripVertical, ImageOff, Plus, Play } from 'lucide-react';
import type { CurationItem } from '@/lib/admin/playlist-curation';
import { galleryMediaFormat } from '@/lib/admin/gallery-presentation';

type Props = {
  item: CurationItem;
  index: number;
  total: number;
  busy: boolean;
  onMove?: (position: number) => void;
  onRemove?: () => void;
  onExclude?: () => void;
  onAdd?: () => void;
  onInspect?: () => void;
  onPlaceSelection?: (side: 'before' | 'after') => void;
  onInsert?: (side: 'before' | 'after') => void;
  onToggle?: () => void;
  checked?: boolean;
  canAdd?: boolean;
  canExclude?: boolean;
  addLabel?: string;
  removeLabel: string;
};

export function PlacementMediaCard({ item, index, total, busy, onMove, onRemove, onExclude, onAdd, onInspect,
  checked, onToggle, onPlaceSelection, onInsert, canAdd = true, canExclude = true, addLabel = 'Sélectionner', removeLabel }: Props) {
  const format = galleryMediaFormat(item);
  const number = index + 1;
  const [manual, setManual] = useState<{ from: number; to: number } | null>(null);
  const position = manual?.from === index ? manual.to : number;
  const [failed, setFailed] = useState(false);
  const title = item.prompt || item.id;
  const selectionLabel = checked ? 'Retirer de la sélection' : addLabel;
  return <article className="placement-item" data-checked={checked || undefined}>
    <div className="placement-poster">
      {item.thumbUrl && !failed ? <Image src={item.thumbUrl} alt="" fill unoptimized loading="lazy"
        draggable={false} onError={() => setFailed(true)}
        sizes="(max-width: 640px) 50vw, (max-width: 1280px) 25vw, 18vw"
        className={format.label === '16:9' ? 'object-cover' : 'object-contain'} />
        : <span className="absolute inset-0 grid place-items-center text-text-muted"><ImageOff size={20} aria-label="Aperçu indisponible" /></span>}
      {onInspect ? <button type="button" className="placement-inspect" onClick={onInspect} disabled={busy}
        title={title} aria-label={`Voir la vidéo · ${title.slice(0, 60)}`}><Play size={22} fill="currentColor" /></button> : null}
      {onAdd ? <button type="button" className="placement-add" disabled={busy || !canAdd} onClick={onAdd}
        aria-pressed={checked} aria-label={`${selectionLabel} · ${title.slice(0, 60)}`}>
        <span>{checked ? <Check size={15}/> : canAdd ? <Plus size={15}/> : null}{selectionLabel}</span>
      </button> : null}
      {onToggle ? <input type="checkbox" className="placement-check" checked={checked} disabled={busy}
        aria-label={`Sélectionner la vidéo ${number}`} onChange={onToggle} /> : null}
      {onMove ? <span className="placement-grip"><GripVertical size={13} />{number}</span> : null}
    </div>
    <div className="placement-info">
      <strong title={title}>{title}</strong>
      <span>{item.engineLabel ?? item.engineId} · {format.label}</span>
    </div>
    <div className="placement-ops">
      {onMove ? <button type="button" title="Mettre en tête" aria-label={`Placer la vidéo ${number} en tête`}
        disabled={busy || index === 0} onClick={() => onMove(1)}><ArrowUpToLine size={16}/></button> : null}
      <details className="relative" data-placement-menu onKeyDown={event => {
        if (event.key === 'Escape') { event.currentTarget.open = false; event.currentTarget.querySelector('summary')?.focus(); }
      }} onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}>
        <summary aria-label={`Actions pour la vidéo ${number}`}><Ellipsis size={17}/></summary>
        <div className="placement-menu" onClick={event => {
          if ((event.target as Element).closest('button')) (event.currentTarget.parentElement as HTMLDetailsElement).open = false;
        }}>
          {onPlaceSelection ? <>
            <button type="button" disabled={busy} onClick={() => onPlaceSelection('before')}>Déplacer la sélection avant</button>
            <button type="button" disabled={busy} onClick={() => onPlaceSelection('after')}>Déplacer la sélection après</button>
          </> : onInsert ? <>
            <button type="button" disabled={busy} onClick={() => onInsert('before')}>Insérer avant</button>
            <button type="button" disabled={busy} onClick={() => onInsert('after')}>Insérer après</button>
          </> : null}
          {onMove ? <>
            <button type="button" disabled={busy || index === 0} aria-label={`Monter la vidéo ${number}`} onClick={() => onMove(index)}>↑ Monter</button>
            <button type="button" disabled={busy || number === total} aria-label={`Descendre la vidéo ${number}`} onClick={() => onMove(index + 2)}>↓ Descendre</button>
            <button type="button" disabled={busy || number === total} onClick={() => onMove(total)}>Placer à la fin</button>
            <div className="flex items-center gap-1 border-y border-border py-1">
              <input type="number" min={1} max={total} value={position} onChange={event => setManual({ from: index, to: Number(event.target.value) })}
                aria-label={`Position de la vidéo ${number}`} className="min-w-0 w-16 rounded border border-border px-2 py-1" />
              <button type="button" disabled={busy || !Number.isInteger(position) || position < 1 || position > total}
                aria-label={`Appliquer la position de la vidéo ${number}`} onClick={() => onMove(position)}>Déplacer</button>
            </div>
          </> : null}
          <a href={`/admin/video-seo?video=${encodeURIComponent(item.id)}`} target="_blank" rel="noreferrer">SEO vidéo ↗</a>
          {onRemove ? <button type="button" disabled={busy} onClick={onRemove}>{removeLabel}</button> : null}
          {onExclude ? <button type="button" disabled={busy || !canExclude} onClick={onExclude}>Exclure de la page</button> : null}
        </div>
      </details>
    </div>
  </article>;
}
