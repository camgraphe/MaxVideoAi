'use client';

import { useMemo } from 'react';
import { MediaLightbox, type MediaLightboxEntry } from '@/components/MediaLightbox';
import { normalizeGenerationObservation } from '@/lib/generation-observation';
import { resolveStableMediaUrl } from '@/lib/media';
import type { VideoGroup, VideoItem } from '@/types/video-groups';

interface GroupViewerModalProps {
  group: VideoGroup | null;
  onClose: () => void;
  onRefreshJob?: (jobId: string) => Promise<void> | void;
  onSaveToLibrary?: (entry: MediaLightboxEntry) => Promise<void>;
}

function isVideo(item: VideoItem): boolean {
  const mediaType = typeof item.meta?.mediaType === 'string' ? String(item.meta.mediaType).toLowerCase() : null;
  if (mediaType === 'video') return true;
  if (mediaType === 'image') return false;
  const url = item.url.toLowerCase();
  return url.endsWith('.mp4') || url.endsWith('.webm') || url.endsWith('.mov');
}

export function GroupViewerModal({ group, onClose, onRefreshJob, onSaveToLibrary }: GroupViewerModalProps) {
  const entries: MediaLightboxEntry[] = useMemo(() => {
    if (!group) return [];
    return group.items.flatMap((item, index) => {
      const label = `Variant ${index + 1}`;
      const video = isVideo(item) ? item.url : undefined;
      const audio = typeof item.audioUrl === 'string' ? item.audioUrl : undefined;
      const thumb = item.thumb ?? (video ? undefined : item.url);
      const rawStatus = typeof item.meta?.status === 'string' ? String(item.meta.status) : undefined;
      const jobIdMeta = typeof item.meta?.jobId === 'string' ? String(item.meta.jobId) : null;
      const jobId = item.jobId ?? jobIdMeta ?? item.id;
      const baseIndexable =
        typeof item.indexable === 'boolean'
          ? item.indexable
          : typeof item.meta?.indexable === 'boolean'
            ? (item.meta.indexable as boolean)
            : undefined;
      const status: MediaLightboxEntry['status'] = (() => {
        if (!rawStatus) return undefined;
        const normalized = rawStatus.toLowerCase();
        if (normalized === 'completed' || normalized === 'ready') return 'completed';
        if (normalized === 'failed' || normalized === 'error') return 'failed';
        if (normalized === 'pending' || normalized === 'loading') return 'pending';
        return undefined;
      })();
      const progress =
        typeof item.meta?.progress === 'number'
          ? Math.max(0, Math.min(100, Math.round(item.meta.progress as number)))
          : undefined;
      const message = typeof item.meta?.message === 'string' ? (item.meta.message as string) : undefined;
      const observation = normalizeGenerationObservation(item.meta?.observation);
      const startedAt = typeof item.meta?.startedAt === 'number' && Number.isFinite(item.meta.startedAt)
        ? item.meta.startedAt
        : undefined;
      const etaSeconds = typeof item.meta?.etaSeconds === 'number' && Number.isFinite(item.meta.etaSeconds)
        ? item.meta.etaSeconds
        : undefined;
      const etaSource = item.meta?.etaSource === 'observed' || item.meta?.etaSource === 'heuristic'
        ? item.meta.etaSource
        : undefined;
      const engineLabel = typeof group.paramsSnapshot?.engineLabel === 'string' ? String(group.paramsSnapshot.engineLabel) : undefined;

      const videoEntry: MediaLightboxEntry = {
        id: item.id,
        label,
        jobId,
        videoUrl: video,
        mediaReadAccess: item.mediaReadAccess,
        playbackVideoUrl: item.playbackVideoUrl,
        previewUrl: item.previewUrl,
        audioUrl: audio,
        imageUrl: !video && !audio ? resolveStableMediaUrl(item.url, thumb) ?? item.url : undefined,
        thumbUrl: thumb,
        aspectRatio: item.aspect,
        status,
        progress,
        observation,
        startedAt,
        etaSeconds,
        etaSource,
        message,
        engineLabel,
        engineId: typeof item.meta?.engineId === 'string' ? item.meta.engineId : typeof group.paramsSnapshot?.engineId === 'string' ? group.paramsSnapshot.engineId : undefined,
        durationSec: item.durationSec,
        createdAt: group.createdAt,
        indexable: baseIndexable,
        visibility: item.visibility ?? (typeof item.meta?.visibility === 'string' ? (item.meta.visibility as 'public' | 'private') : undefined),
        hasAudio:
          typeof item.hasAudio === 'boolean'
            ? item.hasAudio
            : item.meta && typeof item.meta === 'object' && 'hasAudio' in item.meta
              ? Boolean((item.meta as Record<string, unknown>).hasAudio)
              : false,
        mediaType:
          item.meta && typeof item.meta === 'object' && 'mediaType' in item.meta
            ? ((item.meta as Record<string, unknown>).mediaType as 'image' | 'video' | 'audio' | undefined)
            : video
              ? 'video'
              : audio
                ? 'audio'
              : 'image',
      };
      return item.lastFrameUrl ? [videoEntry, { id: `${item.id}-last-frame`, label: 'Last frame', jobId,
        outputRole: 'last_frame' as const,
        imageUrl: item.lastFrameUrl, mediaReadAccess: item.mediaReadAccess?.lastFrameReadAccess, mediaType: 'image' as const, status: 'completed' as const,
        engineId: videoEntry.engineId, engineLabel, createdAt: group.createdAt }] : [videoEntry];
    });
  }, [group]);

  const metadata = useMemo(() => {
    if (!group) return [];
    const details: Array<{ label: string; value: string }> = [];
    if (group.paramsSnapshot?.engineLabel) {
      details.push({ label: 'Engine', value: String(group.paramsSnapshot.engineLabel) });
    }
    if (typeof group.paramsSnapshot?.durationSec === 'number') {
      details.push({ label: 'Duration', value: `${group.paramsSnapshot.durationSec}s` });
    }
    if (group.currency && typeof group.totalCostCents === 'number') {
      const total = (group.totalCostCents / 100).toFixed(2);
      details.push({ label: 'Cost', value: `${group.currency} ${total}` });
    }
    if (group.meta?.batchId) {
      details.push({ label: 'Batch', value: String(group.meta.batchId) });
    }
    return details;
  }, [group]);

  if (!group) {
    return null;
  }

  return (
    <MediaLightbox
      title={`Group ${group.id}`}
      subtitle={new Date(group.createdAt).toLocaleString()}
      prompt={typeof group.paramsSnapshot?.prompt === 'string' ? String(group.paramsSnapshot.prompt) : undefined}
      metadata={metadata}
      entries={entries}
      onClose={onClose}
      onRefreshEntry={
        onRefreshJob
          ? (entry) => {
              const jobId = entry.jobId ?? entry.id;
              if (!jobId) return;
              return onRefreshJob(jobId);
            }
          : undefined
      }
      onSaveToLibrary={onSaveToLibrary}
    />
  );
}
