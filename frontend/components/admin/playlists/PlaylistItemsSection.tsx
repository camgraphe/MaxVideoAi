'use client';

import Image from 'next/image';
import { type DragEvent } from 'react';
import { ArrowUp, ArrowDown, ArrowUpToLine, AudioLines, GripVertical, X } from 'lucide-react';
import clsx from 'clsx';
import { StarterDefaults } from './StarterDefaults';
import { Button } from '@/components/ui/Button';
import { getPlaceholderThumb } from '@/components/admin/playlists/playlist-helpers';
import type { DropPlacement, PlaylistItemRecord } from '@/components/admin/playlists/playlist-types';

type PlaylistItemsSectionProps = {
  items: PlaylistItemRecord[];
  surface?: 'image' | 'audio';
  draggingId: string | null;
  dropAtEnd: boolean;
  dropPlacement: DropPlacement;
  dropTargetId: string | null;
  isItemsDirty: boolean;
  isPending: boolean;
  onCardDragOver: (event: DragEvent<HTMLElement>, videoId: string) => void;
  onDragEnd: () => void;
  onDragOver: (event: DragEvent<HTMLElement>) => void;
  onDragStart: (event: DragEvent<HTMLElement>, videoId: string) => void;
  onDropAtEnd: (event: DragEvent<HTMLElement>) => void;
  onDropOnCard: (event: DragEvent<HTMLElement>, targetVideoId: string) => void;
  onDropOnPlaceholder: (event: DragEvent<HTMLElement>, targetVideoId: string | null, placement: DropPlacement) => void;
  onRemoveVideo: (videoId: string) => void;
  onSaveItems: () => void;
  onCancelOrder: () => void;
  onMoveItem: (videoId: string, offset: number) => void;
};

export function PlaylistItemsSection({
  items, surface,
  draggingId,
  dropAtEnd,
  dropPlacement,
  dropTargetId,
  isItemsDirty,
  isPending,
  onCardDragOver,
  onDragEnd,
  onDragOver,
  onDragStart,
  onDropAtEnd,
  onDropOnCard,
  onDropOnPlaceholder,
  onRemoveVideo,
  onSaveItems,
  onCancelOrder,
  onMoveItem,
}: PlaylistItemsSectionProps) {
  const eligible = items.filter(item => item.starter?.eligible).slice(0, 12);
  const usesDefaults = surface && !eligible.some(item => item.starter?.src);
  return (
    <section className="min-w-0" onPlayCapture={event => {
      event.currentTarget.querySelectorAll('audio').forEach(player => {
        if (player !== event.target && !player.paused) player.pause();
      });
    }}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">Ordre d’affichage</h3>
          <p className="mt-1 text-xs text-text-secondary">
            {surface ? 'Les 12 premiers médias publics de ce type peuvent apparaître dans l’application.'
              : 'Glisse les éléments ou utilise les flèches. Enregistre pour appliquer l’ordre.'}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onCancelOrder}
            disabled={!isItemsDirty || isPending}
          >
            Annuler
          </Button>
          <Button type="button" size="sm" onClick={onSaveItems} disabled={!isItemsDirty || isPending}>
            Enregistrer l’ordre
          </Button>
        </div>
      </div>
      {surface ? <div className="ad-starter-hint">
        <p>{usesDefaults
          ? 'L’application montre ces exemples intégrés tant que la liste ne contient aucun fichier compatible.'
          : 'Vérifie les aperçus avant d’enregistrer.'}</p>
        <a target="_blank" rel="noopener" href={`/admin/moderation?surface=${surface}&bucket=published`}>
          {surface === 'audio' ? 'Choisir un audio en modération' : 'Choisir une image en modération'}
        </a>
      </div> : null}
      {usesDefaults && <StarterDefaults surface={surface}/>}
      <div className="divide-y divide-hairline border-y border-border" onDragOver={onDragOver} onDrop={onDropAtEnd}>
        {items.map((item, index) => (
          <article
            key={item.videoId}
            draggable={!isPending}
            onDragStart={(event) => onDragStart(event, item.videoId)}
            onDragEnd={onDragEnd}
            onDragOver={(event) => onCardDragOver(event, item.videoId)}
            onDrop={(event) => onDropOnCard(event, item.videoId)}
            className={clsx(
              'ad-legacy-item',
              draggingId === item.videoId && 'opacity-40',
              dropTargetId === item.videoId &&
                (dropPlacement === 'before' ? 'border-t-2 border-t-brand' : 'border-b-2 border-b-brand')
            )}
          >
            <GripVertical className="shrink-0 cursor-grab text-text-muted" size={16} aria-hidden="true" />
            <span className="w-5 shrink-0 text-xs tabular-nums text-text-secondary">{index + 1}</span>
            <div className="ad-legacy-thumb">
              {surface === 'audio' ? <AudioLines size={18}/> : <Image
                src={item.thumbUrl || getPlaceholderThumb(item.aspectRatio)}
                alt={item.engineLabel ?? 'Miniature'}
                fill
                unoptimized
                className="object-cover"
              />}
            </div>
            <div className="ad-legacy-description">
              <p className="truncate text-sm font-medium">
                {item.engineLabel ?? 'Modèle inconnu'}
                {surface === 'audio' && item.durationSec != null && item.durationSec > 0 &&
                  <span className="text-xs tabular-nums text-text-muted"> · {item.durationSec} s</span>}
              </p>
              <p className="mt-1 truncate text-xs text-text-secondary">
                {item.starter
                  ? !item.starter.src ? 'Non éligible' : eligible.includes(item) ? 'Sélection de départ' : 'Hors des 12 premières places'
                  : item.isPublishedOnSite ? 'Public' : 'Non publié'}
                {item.prompt ? ` · ${item.prompt}` : ''}
              </p>
            </div>
            {item.starter?.src && surface === 'audio' && <audio controls preload="none" src={item.starter.src}
              aria-label={`Écouter ${item.engineLabel || 'la piste'} · ${index + 1}`}/>}
            <div className="ad-legacy-buttons">
              <button type="button" disabled={index === 0 || isPending} title="Placer en tête"
                aria-label={`Placer l’élément ${index + 1} en tête`} onClick={() => onMoveItem(item.videoId, -index)}
                className="rounded p-2 hover:bg-surface-2 disabled:opacity-30"><ArrowUpToLine size={16}/></button>
              <button
                type="button"
                disabled={index === 0 || isPending}
                onClick={() => onMoveItem(item.videoId, -1)}
                aria-label={`Monter l’élément ${index + 1}`}
                className="rounded p-2 hover:bg-surface-2 disabled:opacity-30"
              >
                <ArrowUp size={16} />
              </button>
              <button
                type="button"
                disabled={index === items.length - 1 || isPending}
                onClick={() => onMoveItem(item.videoId, 1)}
                aria-label={`Descendre l’élément ${index + 1}`}
                className="rounded p-2 hover:bg-surface-2 disabled:opacity-30"
              >
                <ArrowDown size={16} />
              </button>
              <button
                type="button"
                disabled={isPending || isItemsDirty}
                onClick={() => onRemoveVideo(item.videoId)}
                aria-label={`Retirer l’élément ${index + 1} de la collection`}
                className="rounded p-2 text-text-secondary hover:bg-surface-2"
              >
                <X size={16} />
              </button>
            </div>
          </article>
        ))}
        {!items.length && !surface ? (
          <p className="py-10 text-center text-sm text-text-secondary">
            La sélection est vide.
          </p>
        ) : null}
        {draggingId && dropAtEnd ? (
          <div
            className="border-t-2 border-brand py-3 text-xs text-brand"
            onDragOver={onDragOver}
            onDrop={(event) => onDropOnPlaceholder(event, null, 'after')}
          >
            Déposer à la fin
          </div>
        ) : null}
      </div>
      <p role="status" className="mt-3 text-xs text-text-secondary">
        {isItemsDirty ? 'Ordre non enregistré' : `${items.length} élément${items.length === 1 ? '' : 's'}${usesDefaults ? ' dans ta sélection' : ''}`}
      </p>
    </section>
  );
}

export function PlaylistOrderDirtyBar({
  isPending,
  playlistName,
  onSaveItems,
}: {
  isPending: boolean;
  playlistName: string;
  onSaveItems: () => void;
}) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center px-4">
      <div className="pointer-events-auto flex w-full max-w-xl items-center justify-between gap-4 rounded-full border border-brand/30 bg-surface/95 px-4 py-3 shadow-[0_18px_50px_rgba(0,0,0,0.18)] backdrop-blur">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-text-primary">Ordre modifié</p>
          <p className="truncate text-xs text-text-secondary">{playlistName}</p>
        </div>
        <Button
          type="button"
          size="sm"
          onClick={onSaveItems}
          disabled={isPending}
          className="shrink-0 shadow-card ring-2 ring-brand/20"
        >
          Enregistrer l’ordre
        </Button>
      </div>
    </div>
  );
}
