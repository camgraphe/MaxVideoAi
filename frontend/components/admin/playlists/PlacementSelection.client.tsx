'use client';

import { useRef, useState, type DragEvent } from 'react';
import { ArrowDownToLine, ArrowUpToLine, ChevronLeft, ChevronRight, LayoutGrid, List, Search, X } from 'lucide-react';
import { moveCurationIdToPosition, type CurationDraft } from '@/lib/admin/playlist-curation';
import { galleryTail, placeVideos, replaceGalleryTail, SELECTION_WINDOW, type Placement } from '@/lib/admin/playlist-order';
import { PlacementMediaList } from './PlacementMediaList';
import type { usePlacementEditor } from './usePlacementEditor';

type Props = {
  state: ReturnType<typeof usePlacementEditor>;
  onInspect: (id: string) => void;
  onInsert: (target: Placement) => void;
  onExclude: (id: string) => void;
};

export function PlacementSelection({ state, onInspect, onInsert, onExclude }: Props) {
  const { draft, tailIds, openingPreviewIds, query, selectedPage, pages, byId, filtered, windowIds, windowBusy } = state;
  const [list, setList] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const section = useRef<HTMLElement>(null);
  const checked = new Set(picked.filter(id => tailIds.includes(id)));
  const items = windowIds.flatMap(id => byId.get(id) ?? []);
  const locked = state.busy || windowBusy;
  const scroll = () => section.current?.scrollIntoView?.({ block: 'start' });
  const navigate = (page: number) => { state.setSelectedPage(page); scroll(); };
  const change = (next: CurationDraft) => { state.change(next); setPicked([]); };
  const place = (ids: string[], target: Placement) => {
    const next = placeVideos(draft, openingPreviewIds, ids, target, 'move');
    if (next === draft) return;
    change(next);
    const first = galleryTail(next, openingPreviewIds).findIndex(id => ids.includes(id));
    state.search('');
    if (query || Math.floor(first / SELECTION_WINDOW) !== selectedPage || !('anchor' in target)) {
      navigate(Math.max(0, Math.floor(first / SELECTION_WINDOW)));
    }
  };
  const move = (id: string, position: number) => {
    if (position === 1 || position === tailIds.length) {
      place([id], { edge: position === 1 ? 'first' : 'last' });
    } else {
      const next = moveCurationIdToPosition(tailIds, id, position);
      change(replaceGalleryTail(draft, openingPreviewIds, next));
    }
  };
  const dropOnPage = (event: DragEvent, page: number) => {
    event.preventDefault();
    const id = event.dataTransfer.getData('text/plain');
    if (locked || page < 0 || page >= pages || !tailIds.includes(id)) return;
    const ids = checked.has(id) ? [...checked] : [id];
    const anchor = filtered.slice(page * SELECTION_WINDOW, (page + 1) * SELECTION_WINDOW).find(value => !ids.includes(value));
    if (anchor) place(ids, { edge: 'before', anchor });
  };
  const remove = (ids: string[]) => change({ ...draft, orderedIds: draft.orderedIds.filter(id => !ids.includes(id)) });
  const removeLabel = draft.mode === 'hybrid' ? 'Ne plus épingler' : 'Retirer de la galerie';
  const pageButton = (offset: -1 | 1) => {
    const target = selectedPage + offset;
    const label = offset < 0 ? 'Page précédente' : 'Page suivante';
    return <button type="button" onDragOver={event => event.preventDefault()} onDrop={event => dropOnPage(event, target)}
      disabled={locked || target < 0 || target >= pages} onClick={() => navigate(target)} title={label} aria-label={label}>
      {offset < 0 ? <ChevronLeft size={16}/> : <ChevronRight size={16}/>}
    </button>;
  };
  return <section ref={section} aria-label="Vidéos de la galerie" className="placement-selection">
    <div className="placement-toolbar">
      <h3>{draft.mode === 'hybrid' ? 'Vidéos épinglées' : openingPreviewIds.length ? 'Suite de la galerie' : 'Ordre de la galerie'} <span>{query ? filtered.length + ' / ' : ''}{tailIds.length}</span></h3>
      <label className="placement-find"><Search size={15}/>
        <input type="search" maxLength={160} placeholder="Retrouver une vidéo" aria-label="Rechercher dans toute la galerie"
          value={query} onChange={event => state.search(event.target.value)} />
      </label>
      <div className="placement-modes">
        <button type="button" aria-pressed={!list} aria-label="Grille" onClick={() => setList(false)}><LayoutGrid size={15}/></button>
        <button type="button" aria-pressed={list} aria-label="Liste" onClick={() => setList(true)}><List size={16}/></button>
      </div>
      <nav aria-label="Pages de la galerie">
        {pageButton(-1)}
        <select aria-label="Aller à la page" value={selectedPage} disabled={locked || pages === 1} onChange={event => navigate(Number(event.target.value))}>
          {Array.from({ length: pages }, (_, i) => <option key={i} value={i}>{i + 1} / {pages}</option>)}
        </select>
        {pageButton(1)}
      </nav>
    </div>
    {checked.size ? <div className="placement-batch">
      <strong role="status">{checked.size} sélectionnée{checked.size > 1 ? 's' : ''}</strong>
      <button type="button" disabled={locked} onClick={() => place([...checked], { edge: 'first' })}><ArrowUpToLine size={14}/> En tête</button>
      <button type="button" disabled={locked} onClick={() => place([...checked], { edge: 'last' })}><ArrowDownToLine size={14}/> À la fin</button>
      <button type="button" disabled={locked} onClick={() => setPicked([...new Set([...checked, ...items.map(item => item.id)])])}>Sélectionner la page</button>
      <button type="button" disabled={locked} onClick={() => remove([...checked])}>{removeLabel}</button>
      <button type="button" className="ml-auto" onClick={() => setPicked([])} aria-label="Désélectionner"><X size={15}/></button>
    </div> : null}
    {state.windowError ? <p role="alert" className="text-sm text-warning">{state.windowError} <button type="button" onClick={state.retryWindow}>Réessayer</button></p> : null}
    {windowBusy ? <p role="status" className="text-sm text-text-secondary">Chargement…</p> : null}
    {!windowBusy && !state.windowError && !items.length ? <p className="py-5 text-sm text-text-secondary">
      {query ? 'Aucun résultat dans cette galerie.' : 'Ajoute une première vidéo pour composer cette galerie.'}
    </p> : null}
    <PlacementMediaList items={items} busy={locked} list={list} checked={checked} orderedIds={tailIds}
      onMove={move} onDrop={(ids, anchor, edge) => place(ids, { edge, anchor })}
      onToggle={id => setPicked(checked.has(id) ? [...checked].filter(value => value !== id) : [...checked, id])}
      onInsert={(anchor, edge) => onInsert({ anchor, edge })} onRemove={id => remove([id])}
      onPlaceSelection={checked.size ? (anchor, edge) => place([...checked], { edge, anchor }) : undefined}
      removeLabel={removeLabel} onExclude={onExclude} onInspect={onInspect}/>
    {items.length > 1 ? <div className="placement-hint">
      <span>{checked.size ? 'Sur une autre vignette, ouvre le menu pour placer la sélection avant ou après.' : 'Glisse une vignette ou coche plusieurs vidéos pour les déplacer ensemble.'}</span>
      {pages > 1 ? <button type="button" disabled={locked} onClick={() => navigate(selectedPage + 1 < pages ? selectedPage + 1 : 0)}>
        {selectedPage + 1 < pages ? 'Page suivante' : 'Retour au début'} →
      </button> : null}
    </div> : null}
  </section>;
}
