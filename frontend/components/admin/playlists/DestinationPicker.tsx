'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ExternalLink, X } from 'lucide-react';
import { STARTER_MEDIA_SLUGS } from '@/lib/starter-media';
import { searchText } from '@/lib/admin/navigation';
import type { PlaylistDestination } from './playlist-types';

type Props = {
  destinations: PlaylistDestination[];
  selectedId: string | null;
  disabled: boolean;
  onSelect: (id: string) => void;
  onCreateMissingModelPlaylists: () => void;
  onCreateDestination?: (entry: PlaylistDestination) => void;
  createMissingModelPlaylistsDisabled: boolean;
};

function nameOf(page: PlaylistDestination) {
  if (page.kind === 'examples') return 'Galerie principale';
  if (page.kind === 'starter') return 'Vidéos de démarrage';
  if (page.kind === 'audio') return 'Audios de démarrage';
  if (page.kind === 'image') return 'Images de démarrage';
  return page.label;
}

function matches(destination: PlaylistDestination, query: string) {
  const keywords = searchText([nameOf(destination), destination.label, destination.slug, destination.path,
    destination.familyId, destination.modelSlug].join(' '));
  return searchText(query).split(/\s+/).every(word => keywords.includes(word));
}

type SectionId = 'main' | 'families' | 'models' | 'maintenance';

function sectionFor(destination: PlaylistDestination | null): SectionId {
  if (destination?.kind === 'model') return 'models';
  if (destination?.kind === 'family') return 'families';
  if (destination?.kind === 'maintenance') return 'maintenance';
  return 'main';
}

export function DestinationPicker({ destinations, selectedId, disabled, onSelect,
  onCreateMissingModelPlaylists, onCreateDestination, createMissingModelPlaylistsDisabled }: Props) {
  const current = destinations.find(destination => destination.id === selectedId) ?? null;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const url = new URL(window.location.href);
    const starter = url.searchParams.get('starter');
    if (starter !== 'audio' && starter !== 'image') return;
    url.searchParams.delete('starter');
    if (current?.kind === starter && current.playlistId) {
      url.searchParams.set('playlistId', current.playlistId);
    } else if (!url.searchParams.has('playlistId')) {
      setQuery(STARTER_MEDIA_SLUGS[starter]);
      setOpen(true);
    }
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  }, [current]);
  const [query, setQuery] = useState('');
  const [activeSection, setActiveSection] = useState<SectionId>('main');
  const [activeModelFamily, setActiveModelFamily] = useState<string | null>(null);
  const root = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const diagnosticCount = destinations.filter(destination => destination.status !== 'connected').length;
  const missingModelCount = destinations.filter(destination => destination.kind === 'model' && destination.status === 'missing').length;

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
    const outside = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [open]);

  const { sections, modelGroups } = useMemo(() => {
    const filtered = destinations.filter(destination => matches(destination, query.trim()));
    const models = filtered.filter(destination => destination.kind === 'model');
    const familyLabels = new Map(destinations.filter(destination => destination.kind === 'family')
      .map(destination => [destination.familyId, destination.label]));
    const groupedModels = new Map<string, { id: string; label: string; items: PlaylistDestination[] }>();
    for (const model of models) {
      const familyId = model.familyId ?? 'other';
      if (!groupedModels.has(familyId)) groupedModels.set(familyId, {
        id: familyId, label: familyLabels.get(model.familyId) ?? model.familyId ?? 'Autres modèles', items: [],
      });
      groupedModels.get(familyId)!.items.push(model);
    }
    return {
      sections: [
        { id: 'main' as const, label: 'Galerie et démarrage', items: filtered.filter(destination =>
          destination.kind === 'examples' || destination.kind === 'starter' || destination.kind === 'image' || destination.kind === 'audio') },
        { id: 'families' as const, label: 'Familles', items: filtered.filter(destination => destination.kind === 'family') },
        { id: 'models' as const, label: 'Modèles', items: models },
        { id: 'maintenance' as const, label: 'Collections sans page', items: filtered.filter(destination => destination.kind === 'maintenance') },
      ],
      modelGroups: [...groupedModels.values()],
    };
  }, [destinations, query]);

  const searching = Boolean(query.trim());
  const selectedModelGroup = modelGroups.find(family => family.id === activeModelFamily);

  function togglePicker() {
    if (open) { close(); return; }
    setActiveSection(sectionFor(current));
    setActiveModelFamily(current?.kind === 'model' ? current.familyId : null);
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setQuery('');
    triggerRef.current?.focus();
  }

  const renderEntry = (entry: PlaylistDestination) => entry.editable ? (
    <button key={entry.id} type="button" data-destination-id={entry.id} aria-current={selectedId === entry.id ? 'true' : undefined}
      disabled={disabled} onClick={() => { onSelect(entry.id); close(); }}
      className="flex w-full min-w-0 items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand aria-current:bg-brand/10 disabled:opacity-50">
      <span className="min-w-0"><span className="block truncate font-medium">{nameOf(entry)}</span>
        <span className="block truncate text-xs text-text-secondary">{entry.path ?? entry.slug}</span></span>
      <span className="shrink-0 text-xs tabular-nums text-text-secondary">{entry.publicCount} en ligne</span>
    </button>
  ) : (
    <div key={entry.id} data-destination-id={entry.id} data-missing-destination={entry.status === 'missing' ? entry.id : undefined}
      className="placement-missing">
      <div className="flex items-center justify-between gap-2"><span className="font-medium">{nameOf(entry)}</span>
        <span className="text-xs text-warning">{entry.status === 'missing' ? 'À configurer' : 'Sans page'}</span></div>
      <p className="mt-1 text-xs text-text-secondary">{entry.status === 'missing'
        ? `${entry.path ?? entry.slug} · ${entry.publicCount} en ligne.`
        : `La collection ${entry.slug} ne correspond à aucune page active.`}</p>
      {entry.kind === 'audio' || entry.kind === 'image' ?
        <p className="mt-1 text-xs text-text-secondary">Les exemples intégrés restent en ligne jusqu’au premier ajout compatible.</p>
        : entry.warning ? <details className="mt-1 text-xs text-text-secondary"><summary>Diagnostic</summary>{entry.warning}</details> : null}
      {entry.status === 'missing' && onCreateDestination && (['model', 'family', 'image', 'audio'].includes(entry.kind)) ?
        <button type="button" className="ad-button mt-2" data-create-page={entry.id}
          aria-label={`Créer la sélection de ${nameOf(entry)} et l’ouvrir`}
          disabled={disabled || createMissingModelPlaylistsDisabled}
          onClick={() => { onCreateDestination(entry); close(); }}>
          Créer cette sélection
        </button>
        : entry.kind !== 'model' ? <a href="#playlist-maintenance" className="mt-1 inline-block text-xs font-medium text-brand underline" onClick={() => {
        const details = document.getElementById('playlist-maintenance') as HTMLDetailsElement | null;
        if (details) details.open = true;
        close();
      }}>
        Gérer les collections
      </a> : null}
    </div>
  );

  return (
    <section ref={root} data-destination-picker className="placement-destination"
      onKeyDown={event => { if (event.key === 'Escape' && open) { event.stopPropagation(); close(); } }}>
      <h1 className="ad-title">
        <button ref={triggerRef} type="button" aria-haspopup="dialog" aria-expanded={open} disabled={disabled}
          title="Changer de page" onClick={togglePicker}>
          <span>{current ? nameOf(current) : 'Pages exemples'}</span><ChevronDown size={20}/>
        </button>
      </h1>
      <div className="placement-destination-meta">
        <span>{current ? `${current.publicCount} en ligne` : `${destinations.length} pages`}</span>
        {current?.path ? <a data-live-page href={current.path} target="_blank" rel="noreferrer">Voir la page <ExternalLink size={12}/></a> : null}
        <button type="button" disabled={disabled} onClick={togglePicker}>Changer de page</button>
      </div>
      {open ? <div className="placement-pages" role="dialog" aria-label="Choisir une page">
        <div className="placement-pages-search">
          <input ref={searchRef} type="search" value={query} onChange={event => setQuery(event.target.value)}
            aria-label="Rechercher une page" placeholder="Nom, famille, modèle ou URL…" className="ad-input" />
          <button type="button" className="ad-icon" onClick={close} aria-label="Fermer"><X size={15}/></button>
        </div>
        {diagnosticCount ? <p className="text-xs text-text-secondary">{diagnosticCount} pages sans sélection dédiée ou à vérifier</p> : null}
        {missingModelCount ? <div className="placement-setup">
          <span>{missingModelCount} modèle{missingModelCount > 1 ? 's' : ''} sans sélection dédiée</span>
          <button data-create-missing-model-collections type="button"
            disabled={disabled || createMissingModelPlaylistsDisabled}
            onClick={() => { close(); onCreateMissingModelPlaylists(); }}
            className="ad-button">
            Créer {missingModelCount} collection{missingModelCount > 1 ? 's' : ''} vide{missingModelCount > 1 ? 's' : ''}
          </button>
        </div> : null}
        <div className="placement-page-sections">
          {sections.map(group => group.items.length ? <section key={group.id} data-destination-group={group.id}
            data-destination-diagnostics={group.id === 'maintenance' ? '' : undefined}
            className="rounded-lg border border-border/70 bg-surface">
            <h2>
              <button type="button" data-destination-section-toggle={group.id}
                aria-expanded={searching || activeSection === group.id} disabled={searching}
                onClick={() => setActiveSection(previous => previous === group.id ? 'main' : group.id)}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-semibold text-text-primary hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand disabled:cursor-default">
                <span>{group.label}</span>
                <span className="flex items-center gap-2 text-text-secondary"><span className="tabular-nums">{group.items.length}</span>
                  <span aria-hidden="true">{searching || activeSection === group.id ? '⌄' : '›'}</span></span>
              </button>
            </h2>
            {searching || activeSection === group.id ? group.id === 'models' ? <div className="border-t border-border/70 p-2">
              {searching ? <div className="space-y-3">{modelGroups.map(family => <section key={family.id} data-model-family={family.id}>
                <h3 className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-text-muted">{family.label}</h3>
                <div className="space-y-1">{family.items.map(renderEntry)}</div>
              </section>)}</div> : <>
                <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
                  {modelGroups.map(family => <button key={family.id} type="button" data-model-family-toggle={family.id}
                    aria-expanded={activeModelFamily === family.id}
                    onClick={() => setActiveModelFamily(previous => previous === family.id ? null : family.id)}
                    className="flex min-w-0 items-center justify-between gap-2 rounded-md border border-border px-2.5 py-2 text-left text-xs font-medium text-text-primary hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand aria-expanded:border-brand aria-expanded:bg-brand/10">
                    <span className="truncate">{family.label}</span><span className="shrink-0 tabular-nums text-text-secondary">{family.items.length}</span>
                  </button>)}
                </div>
                {selectedModelGroup ? <div data-model-family-panel={activeModelFamily}
                  className="mt-2 space-y-1 border-t border-border/70 pt-2">
                  {selectedModelGroup.items.map(renderEntry)}
                </div> : null}
              </>}
            </div> : <div className={group.id === 'maintenance' ? 'space-y-1 border-t border-border/70 p-2' : 'grid gap-1 border-t border-border/70 p-2 sm:grid-cols-2'}>
              {group.items.map(renderEntry)}
            </div> : null}
          </section> : null)}
          {!sections.some(group => group.items.length) ? <p className="px-2 py-4 text-sm text-text-secondary">Aucune page ne correspond.</p> : null}
        </div>
      </div> : null}
    </section>
  );
}
