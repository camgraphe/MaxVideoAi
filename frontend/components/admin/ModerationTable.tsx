'use client';

import { useMemo, useRef, useState } from 'react';
import { compareChronologically, isFailedVideo, matchesBucket, resolvePublicationState, reviewWaiting } from '@/components/admin/moderation/moderation-table-utils';
import { ModerationTableHeader } from '@/components/admin/moderation/ModerationTableHeader';
import { ModerationTableView } from '@/components/admin/moderation/ModerationTableView';
import { ModerationVideoSeoCandidateButton } from '@/components/admin/moderation/ModerationVideoSeoCandidateButton';
import { ModerationWallView } from '@/components/admin/moderation/ModerationWallView';
import type { ModerationFilters } from '@/lib/admin/moderation-filters';
import type { ModerationBucket, ModerationSurface, ModerationVideo, ModerationViewMode } from '@/components/admin/moderation/moderation-types';
import { useModerationQueue, type ModerationReadOptions } from '@/components/admin/moderation/useModerationQueue';
import { Button } from '@/components/ui/Button';
import { useReviewQuality } from './moderation/ReviewQuality.client';
import { ReviewHistory } from './moderation/ReviewHistory.client';
import { useQualityHistory } from './moderation/useQualityHistory';
import { authFetch } from '@/lib/authFetch';

export type { ModerationBucket, ModerationSurface, ModerationVideo, PlaylistOption, PlaylistTag, PublicationState } from '@/components/admin/moderation/moderation-types';

type ModerationTableProps = {
  videos: ModerationVideo[];
  initialCursor: string | null;
  initialError?: string | null;
  initialBucket?: ModerationBucket;
  initialSurface?: ModerationSurface;
  initialFilters?: ModerationFilters;
  embedded?: boolean;
};

export function ModerationTable({
  videos, initialCursor, initialError, initialBucket = 'not-published', initialSurface = 'video', initialFilters, embedded = false,
}: ModerationTableProps) {
  const { items, setItems, assignments, bucket, surface, filters, nextCursor, loading, error, setError, load } = useModerationQueue({
    items: videos, bucket: initialBucket, surface: initialSurface, filters: initialFilters, initialError, cursor: initialCursor,
  });
  const quality = useReviewQuality();
  const qualityHistory = useQualityHistory();
  const [showQuality,setShowQuality] = useState(false);
  const [isWriting, setWriting] = useState(false);
  const writing = useRef(false);
  const isPending = isWriting || Boolean(loading);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ModerationViewMode>('wall');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const displayItems = useMemo(() => [...items].sort(compareChronologically), [items]);
  const selectedVideo = displayItems.find(item => item.id === selectedId) ?? displayItems[0] ?? null;
  const stats = useMemo(() => {
    const publishedCount = items.filter(item => item.isPublishedOnSite).length;
    return {
      total: items.length, publishedCount, notPublishedCount: items.length - publishedCount,
      legacyMismatchCount: items.filter(item => item.hasLegacyMismatch).length,
      seoWatchCount: items.filter(item => item.seoWatch).length,
    };
  }, [items]);

  function handleThumbnailUpdated(videoId: string, thumbUrl: string) {
    setItems(current => current.map(item => item.id === videoId ? {
      ...item, thumbUrl, updatedAt: new Date().toISOString(),
      media: item.media?.map(output => output.kind === 'video' ? { ...output, thumbUrl } : output),
    } : item));
  }

  function loadBucket(next: ModerationBucket, options?: ModerationReadOptions) {
    if (writing.current) return;
    setFeedback(null);
    void load(next, options);
  }

  async function updateVisibility(video: ModerationVideo, visibility: 'public' | 'private') {
    if (writing.current || isPending || video.canPublish === false) return;
    if (visibility === 'public') {
      if (reviewWaiting(video) || isFailedVideo(video)) return;
      const scope = (video.media?.length ?? 0) > 1 ? '\nLa visibilité concerne la création entière, toutes variantes confondues.' : '';
      if (!window.confirm(`Publier cette création sur les pages publiques du site ?\n${video.engineLabel} · ${video.id}${scope}`)) return;
    }
    writing.current = true;
    setWriting(true);
    setError(null);
    setFeedback(null);
    try {
      const response = await authFetch(`/api/admin/videos/${encodeURIComponent(video.id)}/visibility`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visibility, indexable: visibility === 'public' }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok || !json?.ok || !json.video) throw new Error(json?.error ?? 'Impossible de changer la visibilité.');
      const nextVideo: ModerationVideo = {
        ...video, visibility: json.video.visibility === 'private' ? 'private' : 'public', indexable: Boolean(json.video.indexable),
      };
      nextVideo.publicationState = resolvePublicationState(nextVideo);
      nextVideo.isPublishedOnSite = nextVideo.publicationState === 'published';
      nextVideo.hasLegacyMismatch = nextVideo.publicationState === 'legacy-mismatch';
      setFeedback(nextVideo.isPublishedOnSite ? 'Création publiée.' : 'Création retirée des pages publiques.');
      if (!matchesBucket(nextVideo, bucket)) {
        const index = displayItems.findIndex(item => item.id === video.id);
        const adjacent = displayItems[index + 1] ?? displayItems[index - 1];
        setSelectedId(id => !id || id === video.id ? adjacent?.id ?? null : id);
        setItems(current => current.filter(item => item.id !== video.id));
      } else {
        setItems(current => current.map(item => item.id === video.id ? { ...item, visibility: nextVideo.visibility,
          indexable: nextVideo.indexable, isPublishedOnSite: nextVideo.isPublishedOnSite,
          hasLegacyMismatch: nextVideo.hasLegacyMismatch, publicationState: nextVideo.publicationState } : item));
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Impossible de changer la visibilité.');
    } finally {
      writing.current = false;
      setWriting(false);
    }
  }

  function renderModerationActions(video: ModerationVideo, options?: { compact?: boolean }) {
    if (isFailedVideo(video)) return null;
    if (reviewWaiting(video) && !video.isPublishedOnSite) return <span className="text-xs text-text-muted">Création en cours</span>;
    if (video.canPublish === false) return <span className="text-xs text-text-muted">Consultation seule</span>;
    return <>
      <Button type="button" size="sm" variant="outline" disabled={isPending}
        onClick={() => updateVisibility(video, video.isPublishedOnSite ? 'private' : 'public')}>
        {video.isPublishedOnSite ? 'Rendre privé' : 'Publier sur le site'}
      </Button>
      {surface === 'video' ? <a target="_blank" rel="noopener" href={`/admin/marketing-media?videoId=${encodeURIComponent(video.id)}`}>Copie marketing</a> : null}
      <ModerationVideoSeoCandidateButton key={video.id} compact={options?.compact} disabled={isPending || reviewWaiting(video)} enabled={surface === 'video'}
        onCandidateCreated={(id, outcome) => {
          setItems(current => current.map(item => item.id === id ? { ...item, seoWatch: true, seoAction: undefined } : item));
          setFeedback(outcome === 'existing' ? 'Cette fiche SEO existe déjà. Tu peux l’ouvrir.'
            : outcome === 'restored' ? 'Fiche SEO rétablie avec ses textes.' : 'Brouillon SEO créé.');
        }} onError={setError} video={video}/>
    </>;
  }

  const shared = { bucket, displayItems, isLoadingMore: loading === 'append', loadBucket, nextCursor, renderModerationActions,
    renderPlaylistControls: assignments.renderPlaylistControls, surface };
  return <div className="review-workspace">
    <ModerationTableHeader bucket={bucket} embedded={embedded} filters={filters} isLoadingBucket={isPending}
      onQuality={()=>{quality.viewer.current?.pause();qualityHistory.reload();setShowQuality(true);}} marks={quality.marks.size}
      onLoadBucket={loadBucket} onSetViewMode={setViewMode} stats={stats} surface={surface} viewMode={viewMode}/>
    {showQuality && <ReviewHistory quality={quality} history={qualityHistory} onClose={()=>setShowQuality(false)}/>}
    {feedback ? <p role="status" className="text-sm text-success">{feedback}</p> : null}
    {error ? <p role="alert" className="text-sm text-error">{error}
      <button type="button" className="ml-2 underline" disabled={isPending} onClick={() => loadBucket(bucket)}>Réessayer</button>
    </p> : null}
    {!displayItems.length ? (error ? null : <div className="py-8 text-center text-sm text-text-secondary">
      {loading ? 'Chargement…' : nextCursor ? <Button onClick={() => loadBucket(bucket, { append: true })}>Afficher la suite</Button> : 'Aucune création pour ces filtres.'}
    </div>) : viewMode === 'wall' ?
      <ModerationWallView onRequestPlaylists={assignments.requestPlaylists} quality={quality} {...shared} key={surface} refreshing={isPending}
        onRefresh={jobId => loadBucket(bucket, { jobId })} onSelectVideo={setSelectedId}
        onThumbnailUpdated={handleThumbnailUpdated} playlistAssignments={assignments.playlistAssignments} selectedVideo={selectedVideo}/> :
      <ModerationTableView {...shared} isPending={isPending}
        onInspect={id => { setSelectedId(id); setViewMode('wall'); window.scrollTo({ top: 0 }); }}/>}
  </div>;
}
