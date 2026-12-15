'use client';

import type { ReactNode } from 'react';
import { formatDate, getPublicationLabel } from './moderation-table-utils';
import type { ModerationBucket, ModerationSurface, ModerationVideo } from './moderation-types';
import { ReviewThumbnail } from './ReviewThumbnail';
import { Button } from '@/components/ui/Button';

type ModerationTableViewProps = {
  bucket: ModerationBucket;
  displayItems: ModerationVideo[];
  isLoadingMore: boolean;
  isPending: boolean;
  loadBucket: (bucket: ModerationBucket, options?: { append?: boolean; surface?: ModerationSurface }) => void;
  nextCursor: string | null;
  renderModerationActions: (video: ModerationVideo, options?: { compact?: boolean }) => ReactNode;
  renderPlaylistControls: (video: ModerationVideo, options?: { compact?: boolean; emphasizeAssigned?: boolean; enabled?: boolean }) => ReactNode;
  onInspect?: (id: string) => void;
  surface: ModerationSurface;
};

export function ModerationTableView({ bucket, displayItems, isLoadingMore, isPending, loadBucket, nextCursor,
  renderModerationActions, onInspect, surface }: ModerationTableViewProps) {
  return <div className="review-table">
    <div className="overflow-auto">
      <table className="min-w-full" aria-label="Liste des créations">
        <thead><tr>
          <th scope="col">Aperçu</th><th scope="col">Modèle</th><th scope="col">Création</th>
          <th scope="col">Date</th><th scope="col">Visibilité</th><th scope="col">Actions</th>
        </tr></thead>
        <tbody>
          {displayItems.map(item => <tr key={item.id}>
            <td><button type="button" aria-label={`Examiner ${item.id}`} onClick={() => onInspect?.(item.id)}>
              <ReviewThumbnail item={item} surface={surface} table/>
            </button></td>
            <td><button type="button" onClick={() => onInspect?.(item.id)}>{item.engineLabel}</button></td>
            <td><button type="button" title={item.prompt} className="review-ellipsis" onClick={() => onInspect?.(item.id)}>{item.prompt || item.id}</button></td>
            <td>{formatDate(item.createdAt)}</td>
            <td>{item.canPublish === false ? 'Lecture seule' : getPublicationLabel(item)}</td>
            <td><div className="review-actions">
              <button type="button" onClick={() => onInspect?.(item.id)}>{surface === 'audio' ? 'Écouter' : 'Examiner'}</button>
              {renderModerationActions(item, { compact: true })}
              <a target="_blank" rel="noopener" href={`/admin/jobs?jobId=${encodeURIComponent(item.id)}`}>Détails</a>
            </div></td>
          </tr>)}
        </tbody>
      </table>
    </div>
    {nextCursor ? <Button size="sm" variant="outline" disabled={isLoadingMore || isPending}
      onClick={() => loadBucket(bucket, { append: true, surface })}>{isLoadingMore ? 'Chargement…' : 'Afficher la suite'}</Button> : null}
  </div>;
}
