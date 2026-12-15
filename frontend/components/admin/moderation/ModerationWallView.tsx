'use client';

import { useRef, useState, type ReactNode } from 'react';
import { AudioLines, Check, Copy, ExternalLink, RotateCw } from 'lucide-react';
import { VideoThumbnailEditor } from '@/components/admin/VideoThumbnailEditor.client';
import { formatDate, getPublicationLabel, isFailedVideo, reviewWaiting } from './moderation-table-utils';
import type { ModerationBucket, ModerationSurface, ModerationVideo } from './moderation-types';
import { ReviewQuality, type useReviewQuality } from './ReviewQuality.client';
import { moderationOutputs } from '@/lib/admin/moderation-media';
import { ReviewViewer } from './ReviewViewer.client';
import { ReviewThumbnail } from './ReviewThumbnail';
import { Button } from '@/components/ui/Button';

type ModerationWallViewProps = {
  quality?: ReturnType<typeof useReviewQuality>;
  onRequestPlaylists?: () => void;
  bucket: ModerationBucket;
  displayItems: ModerationVideo[];
  isLoadingMore: boolean;
  loadBucket: (bucket: ModerationBucket, options?: { append?: boolean; surface?: ModerationSurface }) => void;
  nextCursor: string | null;
  onSelectVideo: (videoId: string) => void;
  onThumbnailUpdated: (videoId: string, thumbUrl: string) => void;
  onRefresh?: (videoId: string) => void;
  refreshing?: boolean;
  playlistAssignments: Record<string, Array<{ id: string; name: string }>>;
  renderModerationActions: (video: ModerationVideo, options?: { compact?: boolean }) => ReactNode;
  renderPlaylistControls: (video: ModerationVideo, options?: { compact?: boolean; emphasizeAssigned?: boolean; enabled?: boolean }) => ReactNode;
  selectedVideo: ModerationVideo | null;
  surface: ModerationSurface;
};

export function ModerationWallView(props: ModerationWallViewProps) {
  const { bucket, displayItems, surface, isLoadingMore, loadBucket, nextCursor, onSelectVideo, selectedVideo, playlistAssignments } = props;
  const top = useRef<HTMLDivElement>(null);
  const select = (id: string) => {
    onSelectVideo(id);
    if ((top.current?.getBoundingClientRect().top ?? 0) < -50) top.current?.scrollIntoView?.({ block: 'start' });
  };
  return <div ref={top} className="review-wall">
    {selectedVideo ? <div className="review-focus">
      <ReviewViewer controlsRef={props.quality?.viewer} video={selectedVideo} items={displayItems} surface={surface} onSelect={onSelectVideo}
        onRefresh={props.onRefresh} refreshing={props.refreshing}/>
      <SelectedModerationItem {...props} key={selectedVideo.id} selectedVideo={selectedVideo} />
    </div> : null}
    {surface === 'audio' ? <ol className="review-tracklist" aria-label="Pistes à examiner">
      {displayItems.map((item, index) => {
        const seconds = Math.round(item.media?.find(output => output.kind === 'audio')?.durationSec ?? item.durationSec ?? 0);
        return <li key={item.id} data-mark={props.quality?.marks.get(item.id)?.mark}><button type="button" onClick={() => select(item.id)} aria-pressed={selectedVideo?.id === item.id}>
          <span>{selectedVideo?.id === item.id ? <AudioLines size={17}/> : index + 1}</span>
          <strong title={item.prompt}>{item.media && item.media.length>1 && <small className="qa-variants">{item.media.length} fichiers</small>}{item.prompt?.trim() || 'Piste ' + (index + 1)}</strong>
          <span>{item.engineLabel}</span>
          <span>{seconds > 0 ? Math.floor(seconds/60) + ':' + String(seconds % 60).padStart(2,'0') : '—'}</span>
          <span>{formatDate(item.createdAt)}</span>
        </button></li>;
      })}
    </ol> : <ul className="review-grid" aria-label="Créations à examiner">
      {displayItems.map(item => (
        <li key={item.id} data-mark={props.quality?.marks.get(item.id)?.mark}>
          <button type="button" onClick={() => select(item.id)} aria-pressed={selectedVideo?.id === item.id}
            title={item.prompt || item.id} aria-label={`Examiner ${item.engineLabel} · ${item.prompt?.slice(0, 60) || item.id}`}>
            <ReviewThumbnail item={item} surface={surface} />
            <strong><i data-live={item.isPublishedOnSite || undefined} title={getPublicationLabel(item)}/>{item.engineLabel}</strong>
            <span>{formatDate(item.createdAt)}{playlistAssignments[item.id]?.length ? ' · Galerie' : ''}</span>
          </button>
        </li>
      ))}
    </ul>}
    {nextCursor ? <Button size="sm" variant="outline" disabled={isLoadingMore} onClick={() => loadBucket(bucket, { append: true, surface })}>
      {isLoadingMore ? 'Chargement…' : 'Afficher la suite'}
    </Button> : null}
  </div>;
}

function SelectedModerationItem({ selectedVideo: item, surface, quality, onThumbnailUpdated, renderModerationActions,
  renderPlaylistControls, onRefresh, refreshing, onRequestPlaylists }: ModerationWallViewProps & { selectedVideo: ModerationVideo }) {
  const [copy, setCopy] = useState<'done' | 'error'>();
  const failed = isFailedVideo(item);
  const ready = !failed && !reviewWaiting(item);
  const video = surface === 'video' && ready && item.canPublish !== false;
  const id = encodeURIComponent(item.id);
  return <aside className="review-details" aria-label="Détails de la création">
    <div className="review-details-title">
      <strong>{item.engineLabel}</strong>
      <span data-live={item.isPublishedOnSite || undefined}>{item.canPublish === false ? 'Lecture seule' : getPublicationLabel(item)}</span>
    </div>
    <div className="review-meta">
      <span>{formatDate(item.createdAt)}</span>
      {item.durationSec > 0 && surface !== 'image' ? <span>{item.durationSec} s</span> : null}
      {item.aspectRatio && surface !== 'audio' ? <span>{item.aspectRatio}</span> : null}
    </div>
    {item.message ? <p className="review-issue">{item.message}</p> : null}
    {item.hasLegacyMismatch ? <p className="review-issue">La visibilité et l’indexation diffèrent.</p> : null}
    {item.prompt ? <div className="review-prompt">
      <button type="button" aria-label="Copier le prompt" title="Copier le prompt" onClick={async () => {
        try { await navigator.clipboard.writeText(item.prompt); setCopy('done'); } catch { setCopy('error'); }
      }}>{copy === 'done' ? <Check size={15}/> : <Copy size={15}/>}</button>
      <p>{item.prompt}</p>
      {copy === 'error' ? <small role="status">Copie indisponible. Sélectionne le texte pour le copier.</small> : null}
    </div> : <p>Aucun prompt disponible.</p>}
    {quality && ready && moderationOutputs(item, surface).some(file => !file.thumbnailOnly) ? <ReviewQuality viewer={quality.viewer} item={item} surface={surface} marks={quality.marks} onMark={quality.onMark}/> : null}
    <div className="review-actions">{renderModerationActions(item)}</div>
    <div className="review-links">
      <a target="_blank" rel="noopener" href={`/admin/jobs?jobId=${id}`}>Génération <ExternalLink size={12}/></a>
      {item.userId ? <a target="_blank" rel="noopener" href={`/admin/users/${encodeURIComponent(item.userId)}`}>Compte <ExternalLink size={12}/></a> : null}
      {item.userId ? <a target="_blank" rel="noopener" href={`/admin/legal/reference-reviews?user=${encodeURIComponent(item.userId)}&job=${id}`}>Droits du média <ExternalLink size={12}/></a> : null}
      {video && item.isPublishedOnSite ? <a href={`/video/${id}`} rel="noreferrer" target="_blank">Voir sur le site <ExternalLink size={12}/></a> : null}
      {onRefresh ? <button type="button" onClick={() => onRefresh(item.id)} disabled={refreshing} title="Renouveler les liens de lecture">
        <RotateCw size={13}/> {refreshing ? 'Actualisation…' : 'Recharger'}
      </button> : null}
    </div>
    {ready && item.canPublish !== false && ['video', 'audio', 'image'].includes(surface) ?
    <details onToggle={event => { if (event.currentTarget.open) onRequestPlaylists?.(); }}>
      <summary>{video ? 'Placer dans une page' : 'Exemples de l’application'}</summary>
      {renderPlaylistControls(item, { emphasizeAssigned: true, enabled: true })}
    </details> : null}
    {video && item.videoUrl ? <details>
      <summary>Modifier la miniature</summary>
      <VideoThumbnailEditor videoId={item.id} title={item.prompt} engineLabel={item.engineLabel}
        initialThumbUrl={item.thumbUrl ?? null} videoUrl={item.videoUrl} className="max-w-none"
        onThumbnailUpdated={thumbUrl => onThumbnailUpdated(item.id, thumbUrl)}/>
    </details> : null}
    <details>
      <summary>Données techniques</summary>
      <dl>
        <dt>Génération</dt><dd>{item.id}</dd>
        <dt>Modèle</dt><dd>{item.engineId}</dd>
        <dt>État</dt><dd>{item.status || '—'}</dd>
        <dt>Mise à jour</dt><dd>{formatDate(item.updatedAt)}</dd>
        <dt>Compte</dt><dd>{item.userId || '—'}</dd>
      </dl>
    </details>
  </aside>;
}
