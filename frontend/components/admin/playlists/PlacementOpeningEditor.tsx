'use client';

import Image from 'next/image';
import { Ellipsis, Info, Replace } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { galleryMediaFormat, suggestGalleryOpening } from '@/lib/admin/gallery-presentation';
import { curationItemFormat, type CurationDraft, type CurationItem, type CurationOpening } from '@/lib/admin/playlist-curation';

function closeQuickChoice(control: HTMLElement) {
  const menu = control.closest('details');
  if (menu?.open) {
    menu.open = false;
    menu.querySelector('summary')?.focus({ preventScroll: true });
  }
}

const slots = [
  { name: 'Grand format', format: '16:9' },
  { name: 'Portrait', format: '9:16' },
  { name: 'Haut droit', format: '16:9' },
  { name: 'Bas droit', format: '16:9' },
] as const;

export function PlacementOpeningEditor({ draft, candidates, busy, onChange, onChooseSlot, onInspect, previewIds, readOnly = false, required = false }: {
  required?: boolean;
  readOnly?: boolean;
  previewIds?: string[];
  onChooseSlot?: (index: number) => void;
  onInspect?: (id: string) => void;
  draft: CurationDraft; candidates: CurationItem[]; busy: boolean; onChange: (draft: CurationDraft) => void;
}) {
  const [mobile, setMobile] = useState(false);
  const opening = readOnly
    ? Array.from({ length: 4 }, (_, index) => previewIds?.[index] ?? '') as CurationOpening
    : draft.openingIds ?? (required ? ['', '', '', ''] as CurationOpening : null);
  const suggested = readOnly ? null : suggestGalleryOpening(draft, candidates);
  const canPinFirst = !opening && suggested?.every((id, index) => id === draft.orderedIds[index]);
  const setSlot = (index: number, id: string) => {
    const next = [...(opening ?? ['', '', '', ''])] as CurationOpening;
    next[index] = id;
    onChange({ ...draft, openingIds: next });
  };

  return <section aria-label="Couverture de la galerie" data-opening-board className="space-y-2 rounded-xl border border-border bg-surface-2/60 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h3 className="text-sm font-semibold text-text-primary">À la une</h3>
        <p data-opening-unavailable={readOnly ? '' : undefined} role={readOnly ? 'status' : undefined} className="text-xs text-text-secondary">
          {readOnly ? 'Le stockage de la couverture est désactivé. Les changements modifient l’ordre de la sélection.' : opening ? 'Choisis une vidéo pour la remplacer.' : canPinFirst ? 'Les quatre premières vidéos suivent l’ordre de la page. Fixe-les pour les garder en tête.' : 'La une suit l’ordre de la page. Pour la fixer, choisis trois vidéos 16:9 et un portrait 9:16.'}</p></div>
      <div className="flex flex-wrap items-center gap-2">
        {suggested ? <Button size="sm" variant="ghost" disabled={busy}
          title="Utiliser les premières vidéos compatibles de la sélection chargée, sans enregistrer"
          onClick={() => onChange({ ...draft, openingIds: suggested })}>
          {canPinFirst ? 'Fixer les quatre premières' : opening?.some(Boolean) ? 'Compléter les emplacements' : 'Préremplir la couverture'}
        </Button> : null}
        {opening ? <Button size="sm" variant="ghost" className="placement-toggle-mobile" onClick={() => setMobile(!mobile)}>{mobile ? 'Vue ordinateur' : 'Vue mobile'}</Button> : null}
        {!readOnly && !required ? <Button size="sm" variant="outline" disabled={busy} onClick={() => onChange({ ...draft, openingIds: opening ? null : ['', '', '', ''] })}>
          {opening ? 'Reprendre l’ordre de la page' : 'Choisir les quatre vidéos'}
        </Button> : null}
      </div>
    </div>
    {opening ? <div className="placement-opening" data-mobile={mobile || undefined}>
      {slots.map((slot, index) => {
        const id = opening[index];
        const selected = candidates.find(item => item.id === id);
        const actual = selected ? curationItemFormat(selected) : null;
        const invalid = Boolean(id) && (!selected || actual !== slot.format);
        const options = candidates.filter(item => !draft.excludedIds.includes(item.id) && curationItemFormat(item) === slot.format &&
          (!opening.includes(item.id) || item.id === id));
        return <div key={index} data-opening-slot={index + 1} data-required-format={slot.format} data-opening-id={id || undefined}
          className={`grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_auto] rounded-xl border bg-surface shadow-sm ${invalid ? 'border-amber-400' : 'border-border'}`}>
          <button type="button" disabled={busy || (!onChooseSlot && !selected)} onClick={() => onChooseSlot ? onChooseSlot(index) : selected && onInspect?.(selected.id)}
            aria-label={onChooseSlot ? `Choisir l’emplacement ${index + 1}, ${slot.format}` : `Voir la vidéo ${index + 1}`}
            className={`group relative block min-h-0 w-full overflow-hidden bg-surface-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand`}>
            {selected?.thumbUrl ? <Image src={selected.thumbUrl} alt="" fill unoptimized loading="lazy" sizes="(max-width: 767px) 50vw, 38vw"
              className="object-cover" /> : <span className="absolute inset-0 grid place-items-center px-2 text-center text-xs text-text-muted">{id ? 'Vidéo indisponible' : 'Choisir une vidéo'}</span>}
            <span className="absolute left-2 top-2 rounded-md bg-black/75 px-2 py-1 text-[11px] font-semibold text-white">{slot.name}  {slot.format}</span>
            {selected ? <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-2 py-1 text-[11px] font-medium text-white group-hover:bg-brand"><Replace size={14} className="inline"/>{index === 0 ? ' Remplacer' : ''}</span> : null}
            {invalid ? <span className="absolute bottom-2 left-2 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">{selected ? galleryMediaFormat(selected).label : 'Indisponible'} → {slot.format}</span> : null}
          </button>
          <div className="flex min-w-0 items-center gap-2 px-2 py-1.5 text-[11px]">
            <p className="min-w-0 flex-1 truncate font-medium text-text-primary">{selected?.engineLabel ?? selected?.engineId ?? (id ? id : 'Emplacement vide')}</p>
            {selected && onInspect ? <button type="button" disabled={busy} onClick={() => onInspect(selected.id)} className="shrink-0 font-semibold text-brand hover:underline" aria-label={`Détails de l’emplacement ${index + 1}`}><Info size={14}/></button> : null}
            {!readOnly ? <details className="relative shrink-0" data-placement-menu
              onKeyDown={event => {
                if (event.key === 'Escape') {
                  event.currentTarget.open = false;
                  event.currentTarget.querySelector('summary')?.focus();
                }
              }}
              onBlur={event => {
                if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
              }}>
              <summary className="cursor-pointer list-none rounded border border-border px-1.5 py-0.5 font-semibold text-text-secondary hover:bg-surface-2" aria-label={`Options de l’emplacement ${index + 1}`}><Ellipsis size={14}/></summary>
              <div className="absolute bottom-full right-0 z-20 mb-1 w-48 space-y-2 rounded-lg border border-border bg-surface p-2 text-xs shadow-xl">
                <label className="block text-text-secondary">Sélection rapide
                  <select aria-label={`Emplacement ${index + 1}`} disabled={busy} value={id} onChange={event => {
                      closeQuickChoice(event.currentTarget);
                      setSlot(index, event.target.value);
                    }}
                    className="mt-1 w-full min-w-0 rounded-md border border-border bg-bg px-2 py-1.5 text-xs text-text-primary">
                    <option value="">Vidéo {slot.format}</option>
                    {options.map(item => <option key={item.id} value={item.id}>{item.engineLabel ?? item.engineId} · {item.prompt.slice(0, 70) || item.id}</option>)}
                  </select>
                </label>
                {selected ? <>
                  <button type="button" disabled={busy} onClick={event => { closeQuickChoice(event.currentTarget); setSlot(index, ''); }} className="block w-full rounded px-1 py-1 text-left text-text-secondary hover:bg-surface-2">Libérer l’emplacement {index + 1}</button>
                  <a href={`/admin/video-seo?video=${encodeURIComponent(selected.id)}`} target="_blank" rel="noopener" className="block rounded px-1 py-1 text-brand hover:bg-surface-2">SEO vidéo ↗</a>
                </> : null}
              </div>
            </details> : null}
          </div>
        </div>;
      })}
    </div> : null}
  </section>;
}
