'use client';

import type { PlaylistDestination } from './playlist-types';

type Props = {
  destinations: PlaylistDestination[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  disabled: boolean;
};

export function chooseInitialDestination(destinations: PlaylistDestination[]) {
  return destinations.find(destination => destination.id === 'examples' && destination.status === 'connected')
    ?? destinations.find(destination => destination.kind === 'family' && destination.status === 'connected')
    ?? destinations.find(destination => destination.status === 'connected');
}

export function DestinationSwitcher({ destinations, selectedId, onSelect, disabled }: Props) {
  const examples = destinations.find(destination => destination.id === 'examples');
  const starter = destinations.find(destination => destination.id === 'starter');
  const direct = (destination: PlaylistDestination | undefined, label: string) => (
    <button type="button" data-destination-id={destination?.id} aria-pressed={selectedId === destination?.id}
      disabled={disabled || !destination?.editable} onClick={() => destination && onSelect(destination.id)}
      className="rounded-md border border-border px-3 py-2 text-sm font-medium aria-pressed:border-brand aria-pressed:bg-brand/10 disabled:opacity-50">
      {label}{destination?.status === 'missing' ? ' · À créer' : ''}
    </button>
  );
  const missing = [examples, starter].filter((destination): destination is PlaylistDestination => destination?.status === 'missing');
  return (
    <div className="space-y-3">
    {missing.map(destination => <div key={destination.id} role="alert" data-missing-destination={destination.id}
      className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      <p><strong>{destination.label}</strong> nécessite la collection <code>{destination.slug}</code>. {destination.warning}</p>
      <a href="#playlist-maintenance" className="mt-1 inline-block underline" onClick={() => {
        const details = document.getElementById('playlist-maintenance') as HTMLDetailsElement | null;
        if (details) details.open = true;
      }}>Gérer les collections</a>
    </div>)}
    <nav aria-label="Groupes de pages" className="flex flex-wrap gap-2">
      {direct(examples, 'Exemples')}
      {direct(starter, 'Vidéos de découverte')}
      <a href="#playlist-families" className="rounded-md border border-border px-3 py-2 text-sm font-medium">Familles</a>
      <a href="#playlist-models" className="rounded-md border border-border px-3 py-2 text-sm font-medium">Modèles</a>
      <a href="#playlist-image-audio" className="rounded-md border border-border px-3 py-2 text-sm font-medium">Image / audio</a>
    </nav>
    </div>
  );
}
