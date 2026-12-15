'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { usePlacementEditor } from './usePlacementEditor';
import { validateCurationOpening, type CurationOpening } from '@/lib/admin/playlist-curation';
import { PlacementOpeningEditor } from './PlacementOpeningEditor';
import { PlacementCandidatePicker } from './PlacementCandidatePicker';
import { PlacementExplorerDialog } from './PlacementExplorerDialog';
import { Plus, Undo2, Redo2, Eye } from 'lucide-react';
import { galleryTail, placeVideos, SELECTION_WINDOW, type Placement } from '@/lib/admin/playlist-order';
import { PlacementSelection } from './PlacementSelection.client';
import { PlacementMediaInspector } from './PlacementMediaInspector';
import { PlacementDraftActions } from './PlacementDraftActions';
import { PlacementPreviewDialog } from './PlacementPreviewDialog';

type Props = {
  playlistId: string;
  fallback?: ReactNode;
  onStateChange?: (state: { dirty: boolean; busy: boolean }) => void;
  onSaved?: () => void | Promise<void>;
};
export function PlacementEditor({ playlistId, onStateChange, onSaved, fallback }: Props) {
  const state = usePlacementEditor(playlistId, onStateChange, onSaved);
  const [target, setTarget] = useState<Placement>({ edge: 'first' });
  const [slot, setSlot] = useState<number | null>(null);
  const [explorerOpen, setExplorerOpen] = useState(false);
  const [candidateId, setCandidateId] = useState('');
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const { loaded, draft, busy, dirty, change, preview } = state;
  useEffect(() => {
    setPreviewOpen(Boolean(preview));
  }, [preview]);
  useEffect(() => {
    if (!loaded?.snapshot.supported || !loaded.snapshot.available || window.location.pathname !== '/admin/playlists') return;
    const url = new URL(window.location.href);
    if (url.searchParams.has('playlistId') && url.searchParams.get('playlistId') !== playlistId) return;
    const exact = url.searchParams.get('videoId')?.trim() ?? '';
    if (url.searchParams.get('add') !== '1' && !exact) return;
    url.searchParams.delete('add');
    url.searchParams.delete('videoId');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    if (exact && exact.length <= 200 && (draft.orderedIds.includes(exact) || state.openingPreviewIds.includes(exact))) {
      if (state.openingPreviewIds.includes(exact)) setInspectedId(exact);
      else state.search(exact);
    } else {
      setCandidateId(exact.length <= 200 ? exact : '');
      setExplorerOpen(true);
    }
  }, [loaded, draft.orderedIds, playlistId, state]);
  const editing = !explorerOpen && !previewOpen && !inspectedId;
  useEffect(() => {
    if (!editing) return;
    function keyboard(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.key.toLowerCase() !== 'z') return;
      if ((event.target as Element | null)?.closest?.('input, textarea, select, [contenteditable=true]')) return;
      event.preventDefault();
      state.travel(event.shiftKey ? 'redo' : 'undo');
    }
    document.addEventListener('keydown', keyboard);
    return () => document.removeEventListener('keydown', keyboard);
  }, [editing, state]);
  let openingError: string | null = null;
  try { validateCurationOpening(draft, loaded?.candidates ?? []); }
  catch (error) {
    const format = (error as Error).message.match(/Opening slot (\d+) requires a ([\d:]+)/);
    openingError = format ? `L’emplacement ${format[1]} nécessite une vidéo au format ${format[2]}.`
      : draft.openingIds?.some(id => !id) ? 'Choisis une vidéo pour chacun des quatre emplacements.'
      : 'Choisis quatre vidéos différentes encore disponibles.';
  }
  if (loaded?.snapshot.openingAvailable && loaded.snapshot.slug.startsWith('family-') && !loaded.snapshot.config && !draft.openingIds)
    openingError = 'Choisis les quatre vidéos de couverture pour activer cette famille.';
  const insert = (position: Placement) => { setCandidateId(''); setSlot(null); setTarget(position); setExplorerOpen(true); };
  const add = (ids: string[], position: Placement) => {
    const next = placeVideos(draft, state.openingPreviewIds, ids, position, 'insert');
    if (next === draft) return;
    const index = galleryTail(next, state.openingPreviewIds).indexOf(ids[0]);
    change(next);
    state.search('');
    state.setSelectedPage(Math.max(0, Math.floor(index / SELECTION_WINDOW)));
    setExplorerOpen(false);
    document.querySelector('.placement-selection')?.scrollIntoView?.({ block: 'start' });
  };
  const inspectedItem = inspectedId ? state.byId.get(inspectedId) : null;
  const withoutOpeningVideo = (id: string) => draft.openingIds?.map(value => value === id ? '' : value) as CurationOpening | null | undefined;
  const remove = (id: string, excluded = false) =>
    change({
      ...draft,
      openingIds: withoutOpeningVideo(id),
      orderedIds: draft.orderedIds.filter(value => value !== id),
      excludedIds: excluded ? [...new Set([...draft.excludedIds, id])] : draft.excludedIds,
    });
  const exclude = (id: string) => remove(id, true);
  const canPublish = dirty || Boolean(loaded?.removedCount) || !loaded?.snapshot.config;
  if (!loaded)
    return (
      <div>
        <p role="status">{state.error ?? 'Chargement de la galerie…'}</p>
        {state.error ? (
          <Button onClick={state.reload} disabled={busy}>
            Réessayer
          </Button>
        ) : null}
      </div>
    );
  if (loaded.snapshot.available && !loaded.snapshot.supported && !loaded.snapshot.config && fallback)
    return <>{fallback}</>;
  if (!loaded.snapshot.available || !loaded.snapshot.supported)
    return (
      <p className="text-sm text-text-secondary">L’éditeur est indisponible pour cette page.</p>
    );
  return (
    <div className="placement-editor" onPointerDownCapture={event => {
      event.currentTarget.querySelectorAll<HTMLDetailsElement>('[data-placement-menu][open]').forEach(menu => {
        if (!menu.contains(event.target as Node)) menu.open = false;
      });
    }}>
      <div className="placement-command">
        <button type="button" className="placement-icon" disabled={busy || !state.canUndo} title="Annuler la dernière modification (⌘ Z)" aria-label="Annuler la dernière modification" onClick={() => state.travel('undo')}><Undo2 size={16}/></button>
        <button type="button" className="placement-icon" disabled={busy || !state.canRedo} title="Rétablir (⇧ ⌘ Z)" aria-label="Rétablir" onClick={() => state.travel('redo')}><Redo2 size={16}/></button>
        <Button size="sm" variant="outline" disabled={busy || !!openingError} onClick={() => preview ? setPreviewOpen(true) : state.makePreview()}><Eye size={16}/> Aperçu</Button>
        <Button size="sm" onClick={() => insert({ edge: 'first' })} disabled={busy}><Plus size={16}/>Ajouter des vidéos</Button>
      </div>
      {loaded.snapshot.openingAvailable ? <PlacementOpeningEditor draft={draft} candidates={loaded.candidates} busy={busy} required={!loaded.snapshot.config && loaded.snapshot.slug.startsWith('family-')} onChange={next => { change(next); if (!next.openingIds) setSlot(null); }} onChooseSlot={index => { setCandidateId(''); setSlot(index); setExplorerOpen(true); }} onInspect={setInspectedId} />
        : <PlacementOpeningEditor draft={draft} candidates={loaded.candidates} busy={busy} readOnly
          previewIds={state.openingPreviewIds} onChange={change} onChooseSlot={index => { setCandidateId(''); setSlot(index); setExplorerOpen(true); }} onInspect={setInspectedId} />}
      {loaded.removedCount ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {loaded.removedCount} médias indisponibles seront retirés de la sélection au prochain enregistrement.
        </p>
      ) : null}
      {!loaded.snapshot.isPublic ? (
        <p className="text-sm text-warning">Cette collection est privée. La page publique restera vide.</p>
      ) : null}
      {openingError ? <p role="status" className="text-sm text-warning">{openingError}</p> : null}
      {state.error ? (
        <p role="alert" className="text-sm text-error">
          {state.error}
        </p>
      ) : null}
      {state.message ? (
        <p role="status" className="text-sm text-success">
          {state.message}
        </p>
      ) : null}
      <PlacementSelection state={state} onInspect={setInspectedId} onInsert={insert} onExclude={exclude}/>
      {explorerOpen ? <PlacementExplorerDialog open={explorerOpen} slot={slot} onClose={() => { setExplorerOpen(false); setSlot(null); }}>
        <PlacementCandidatePicker playlistId={playlistId} initialPage={candidateId ? undefined : loaded.candidatePage} initialExactId={candidateId} draft={draft} busy={busy} slot={slot}
        onCancelSlot={() => { setExplorerOpen(false); setSlot(null); }} onItems={state.rememberItems} onChooseSlot={(id) => {
          if (slot === null) return;
          if (!loaded.snapshot.openingAvailable) {
            const next = [...draft.orderedIds];
            const oldIndex = next.indexOf(id);
            if (oldIndex >= 0) {
              [next[slot], next[oldIndex]] = [next[oldIndex], next[slot]];
            } else if (slot < next.length) {
              const replaced = next[slot];
              next[slot] = id;
              next.splice(Math.min(4, next.length), 0, replaced);
            } else {
              next.splice(slot, 0, id);
            }
            change({ ...draft, orderedIds: next }); setSlot(null); setExplorerOpen(false);
            return;
          }
          const openingIds = [...(draft.openingIds ?? ['', '', '', ''])] as [string, string, string, string];
          openingIds[slot] = id;
          change({ ...draft, openingIds }); setSlot(null); setExplorerOpen(false);
        }}
        target={target} anchorTitle={'anchor' in target ? state.byId.get(target.anchor)?.prompt : undefined}
        onAdd={add} onExclude={exclude} />
      </PlacementExplorerDialog> : null}
      <details className="border-t border-border pt-4">
        <summary className="cursor-pointer text-sm">Vidéos exclues de la page · {draft.excludedIds.length}</summary>
        <ul className="mt-3 space-y-2">
          {draft.excludedIds.map((id) => (
            <li key={id} className="flex justify-between gap-3 text-sm">
              <span className="truncate">{loaded.candidates.find((item) => item.id === id)?.prompt ?? id}</span>
              <button
                disabled={busy}
                onClick={() =>
                  change({
                    ...draft,
                    excludedIds: draft.excludedIds.filter((value) => value !== id),
                  })
                }
              >
                Restaurer
              </button>
            </li>
          ))}
        </ul>
      </details>
      <PlacementDraftActions dirty={dirty} busy={busy} preview={preview} openingError={openingError}
        mode={draft.mode} canPreview={canPublish}
        needsAdoption={!loaded.snapshot.config} onModeChange={mode => void state.changeMode(mode)}
        onCancel={() => { state.cancel(); setSlot(null); setExplorerOpen(false); }}
        onPreview={state.makePreview} onSave={state.save}
        onReload={() => { if (!dirty || window.confirm('Abandonner les modifications et recharger cette galerie ?')) void state.reload(); }} />
      {inspectedItem ? <PlacementMediaInspector item={inspectedItem} onClose={() => setInspectedId(null)}
        onRemove={() => remove(inspectedItem.id)}
        onExclude={() => exclude(inspectedItem.id)} /> : null}
      {preview && previewOpen ? <PlacementPreviewDialog preview={preview} onClose={() => setPreviewOpen(false)} busy={busy} onSave={canPublish ? state.save : undefined} /> : null}
    </div>
  );
}
