'use client';
import { useEffect, useRef, useState } from 'react';
import { getExampleFamilyIds, getExampleFamilyLabel, getExampleFamilyModelSlugs } from '@/lib/model-families';
import { authFetch } from '@/lib/authFetch';
import { curationItemFormat, type CurationDraft, type CurationItem } from '@/lib/admin/playlist-curation';
import type { Placement } from '@/lib/admin/playlist-order';
import { Button } from '@/components/ui/Button';
import { PlacementMediaList } from './PlacementMediaList';

type Page = { items: CurationItem[]; total: number; nextCursor: string | null };
export function PlacementCandidatePicker({ playlistId, initialPage, initialExactId, draft, busy, slot, target, anchorTitle, onItems, onAdd, onExclude, onChooseSlot, onCancelSlot }: {
  playlistId: string; initialPage?: Page; initialExactId?: string; draft: CurationDraft; busy: boolean; slot: number | null;
  onCancelSlot: () => void;
  target?: Placement;
  anchorTitle?: string;
  onItems: (items: CurationItem[]) => void; onAdd: (ids: string[], placement: Placement) => void;
  onExclude: (id: string) => void; onChooseSlot: (id: string) => void;
}) {
  const [page, setPage] = useState<Page>(initialPage ?? { items: [], total: 0, nextCursor: null });
  const [picks, setPicks] = useState<string[]>([]);
  const [edge, setEdge] = useState<Placement['edge']>(target?.edge ?? 'first');
  const anchor = target && 'anchor' in target ? target.anchor : '';
  const position: Placement = edge === 'before' || edge === 'after' ? { edge, anchor } : { edge };
  const eligible = picks.filter(id => !draft.excludedIds.includes(id) && !draft.orderedIds.includes(id) && !draft.openingIds?.includes(id));
  const [query, setQuery] = useState('');
  const [family, setFamily] = useState('');
  const [model, setModel] = useState('');
  const [format, setFormat] = useState('');
  const [exactId, setExactId] = useState(initialExactId ?? '');
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const first = useRef(true);
  const section = useRef<HTMLElement>(null);
  useEffect(() => { if (slot !== null) section.current?.scrollIntoView?.({ block: 'start' }); }, [slot]);
  const requiredFormat = slot === null ? format : slot === 1 ? '9:16' : '16:9';
  const cursor = cursors.at(-1);
  useEffect(() => {
    if (first.current && initialPage && slot === null) { first.current = false; return; }
    first.current = false;
    const controller = new AbortController();
    let active = true;
    setLoading(true); setError(null);
    const params = new URLSearchParams({ limit: '48' });
    if (query) params.set('q', query);
    if (family) params.set('familyId', family);
    if (model) params.set('modelSlug', model);
    if (requiredFormat) params.set('format', requiredFormat);
    if (exactId) params.set('exactId', exactId);
    if (cursor) params.set('cursor', cursor);
    void authFetch(`/api/admin/playlists/${playlistId}/curation/candidates?${params}`, { signal: controller.signal }).then(async response => {
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error ?? 'Impossible de charger les vidéos.');
      if (active) { setPage(data); onItems(data.items); }
    }).catch(error => { if (active) setError(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [playlistId, query, family, model, requiredFormat, exactId, cursor, onItems, initialPage, slot]);
  // Cursor tokens are bound to filters; never reuse a previous search's cursor.
  useEffect(() => { setCursors([null]); }, [slot]);
  const filter = (setter: (value: string) => void, value: string) => { setter(value); setCursors([null]); };
  const choose = (id: string) => {
    if (draft.excludedIds.includes(id) || draft.openingIds?.includes(id)) return;
    if (slot !== null) {
      const item = page.items.find(item => item.id === id);
      if (item && curationItemFormat(item) === requiredFormat) onChooseSlot(id);
    } else if (!draft.orderedIds.includes(id)) {
      setPicks(current => current.includes(id) ? current.filter(pick => pick !== id) : [...current, id]);
    }
  };
  const label = (id: string) => {
    if (draft.excludedIds.includes(id)) return 'Exclue';
    if (draft.openingIds?.includes(id)) return 'À la une';
    if (slot !== null) return 'Choisir';
    if (draft.orderedIds.includes(id)) return 'Déjà en place';
    const picked = eligible.indexOf(id);
    return picked >= 0 ? `Nº ${picked + 1}` : 'Sélectionner';
  };
  return <section ref={section} aria-label="Vidéos disponibles" className="space-y-3">
    <h3 className="text-sm font-semibold">{slot === null ? 'Vidéos disponibles' : `Emplacement ${slot + 1} · ${requiredFormat}`} · {page.total}</h3>
    {slot !== null ? <Button size="sm" variant="outline" onClick={onCancelSlot}>Annuler le choix</Button> : null}
    <div className="grid gap-2 sm:grid-cols-2">
      <input aria-label="Rechercher des médias" placeholder="Modèle, description ou identifiant" value={query} onChange={e => filter(setQuery, e.target.value)} className="min-w-0 rounded border border-border p-2 text-sm" />
      <select aria-label="Filtrer par famille" value={family} onChange={e => { filter(setFamily, e.target.value); setModel(''); }} className="min-w-0 rounded border border-border p-2 text-sm"><option value="">Toutes les familles</option>{getExampleFamilyIds().map(id => <option key={id} value={id}>{getExampleFamilyLabel(id) ?? id}</option>)}</select>
      <input list="curation-models" aria-label="Filtrer par modèle" placeholder="Tous les modèles" value={model} onChange={e => filter(setModel, e.target.value)} className="min-w-0 rounded border border-border p-2 text-sm" />
      <datalist id="curation-models">{(family ? getExampleFamilyModelSlugs(family) : getExampleFamilyIds().flatMap(getExampleFamilyModelSlugs)).map(slug => <option key={slug} value={slug} />)}</datalist>
      <select aria-label="Filtrer par format" disabled={slot !== null} value={requiredFormat} onChange={e => filter(setFormat, e.target.value)} className="rounded border border-border p-2 text-sm"><option value="">Tous les formats</option><option>16:9</option><option>9:16</option></select>
    </div>
    <details open={initialExactId ? true : undefined} className="text-xs text-text-secondary"><summary className="cursor-pointer">Identifiant exact</summary>
      <input aria-label="Identifiant vidéo" placeholder="Identifiant vidéo" value={exactId} onChange={e => filter(setExactId, e.target.value)} className="mt-2 w-full min-w-0 rounded border border-border p-2 text-sm" />
    </details>
    {error ? <p role="alert">{error}</p> : null}
    {!loading && !error && !page.total ? <p className="py-5 text-sm text-text-secondary">{exactId ? 'Cette vidéo est indisponible ou non éligible sur cette page.' : 'Aucun média pour ces filtres.'}</p> : null}
    <PlacementMediaList checked={new Set(eligible)} items={page.items} busy={busy || loading || Boolean(error)} onAdd={choose}
      addLabel={label}
      canAdd={id => !draft.excludedIds.includes(id) && !draft.openingIds?.includes(id) &&
        (slot !== null ? curationItemFormat(page.items.find(item => item.id === id)!) === requiredFormat : !draft.orderedIds.includes(id))}
      canExclude={id => !draft.openingIds?.includes(id) && !draft.excludedIds.includes(id)}
      onExclude={id => { setPicks(current => current.filter(value => value !== id)); onExclude(id); }} />
    <div className="flex items-center gap-3 text-sm">
      <Button size="sm" disabled={loading || cursors.length === 1} onClick={() => setCursors(cursors.slice(0,-1))}>Précédente</Button>
      <span role="status">{loading ? 'Chargement…' : `Page ${cursors.length}`}</span>
      <Button size="sm" disabled={loading || !page.nextCursor || Boolean(error)} onClick={() => setCursors([...cursors, page.nextCursor])}>Suivante</Button>
    </div>
    {slot === null ? <footer className="placement-confirm">
      <label>Insérer
        <select aria-label="Emplacement des nouvelles vidéos" value={edge} onChange={event => setEdge(event.target.value as Placement['edge'])}>
          <option value="first">En tête de galerie</option>
          {anchor ? <>
            <option value="before">Avant · {anchorTitle?.slice(0, 34) || anchor}</option>
            <option value="after">Après · {anchorTitle?.slice(0, 34) || anchor}</option>
          </> : null}
          <option value="last">À la fin</option>
        </select>
      </label>
      <Button size="sm" onClick={() => onAdd(eligible, position)}
        disabled={busy || !eligible.length || (('anchor' in position) && !draft.orderedIds.includes(position.anchor))}>
        Ajouter {eligible.length || ''} {eligible.length === 1 ? 'vidéo' : 'vidéos'}
      </Button>
    </footer> : null}
  </section>;
}
