'use client';

/* eslint-disable @next/next/no-img-element */

import { useState } from 'react';
import { Film } from 'lucide-react';
import styles from '../../_styles/viewer.module.css';
import { clipVisualStyleFor } from './useProgramPlaybackSync';
import type { AudioPlaybackLayer, PlaybackLayer } from './useProgramPlaybackSync';
import type { StudioCopy } from '../../../_lib/studio-copy';

type ProgramPlaybackLayersProps = {
  copy: StudioCopy['viewer']['monitor'];
  audioPlaybackLayers: AudioPlaybackLayer[];
  linkedAudioGroupIds: Set<string>;
  playbackLayers: PlaybackLayer[];
  shouldShowEmptyState: boolean;
  allowFrameCapture?: boolean;
  registerPlaybackAudio: (audio: HTMLAudioElement | null) => void;
  registerPlaybackVideo: (video: HTMLVideoElement | null) => void;
  syncPlaybackAudios: () => void;
  syncPlaybackVideos: () => void;
  onMediaAccessError?: (item: PlaybackLayer['item']) => void;
  /** Retry a failed decoder even when a same-second renewal returns the same signed URL. */
  mediaReloadKeys?: Readonly<Record<string, number>>;
};

type VisualProps = Pick<ProgramPlaybackLayersProps,
  'registerPlaybackVideo' | 'syncPlaybackVideos' | 'onMediaAccessError' | 'allowFrameCapture' | 'linkedAudioGroupIds'
> & { layer: PlaybackLayer };

/** A signed clip can be playable while refusing pixel access. Try anonymous
 * access only in the opt-in viewer. Remount once for ordinary playback on
 * failure, leaving the normal authorization/renewal path in charge after that. */
function VisualLayer({
  layer, registerPlaybackVideo, syncPlaybackVideos, onMediaAccessError, allowFrameCapture, linkedAudioGroupIds,
}: VisualProps) {
  const [playbackOnly, setPlaybackOnly] = useState<string>();
  const readable = allowFrameCapture && /^https?:\/\//i.test(layer.url) && playbackOnly !== layer.url;
  const onError = () => {
    if (readable) setPlaybackOnly(layer.url);
    else onMediaAccessError?.(layer.item);
  };
  return layer.mediaKind === 'image' ? (
    <img
      key={readable ? 'capture' : 'playback'}
      crossOrigin={readable ? 'anonymous' : undefined}
      className={`${styles.viewerVideoLayer} ${layer.isVisible ? styles.viewerVideoLayerVisible : ''}`}
      data-playback-image-item-id={layer.item.id}
      src={layer.url}
      alt=""
      onError={onError}
      style={clipVisualStyleFor(layer)}
    />
  ) : (
    <video
      key={readable ? 'capture' : 'playback'}
      crossOrigin={readable ? 'anonymous' : undefined}
      ref={registerPlaybackVideo}
      className={`${styles.viewerVideoLayer} ${layer.isVisible ? styles.viewerVideoLayerVisible : ''}`}
      controls={false}
      data-playback-item-id={layer.item.id}
      muted={
        layer.opacity <= 0.001 ||
        Boolean(layer.item.audioMix?.muted) ||
        Boolean(layer.item.linkedGroupId && linkedAudioGroupIds.has(layer.item.linkedGroupId))
      }
      onLoadedMetadata={syncPlaybackVideos}
      onError={onError}
      playsInline
      preload="auto"
      src={layer.url}
      style={clipVisualStyleFor(layer)}
    />
  );
}

export function ProgramPlaybackLayers({
  allowFrameCapture,
  copy,
  audioPlaybackLayers,
  linkedAudioGroupIds,
  playbackLayers,
  shouldShowEmptyState,
  registerPlaybackAudio,
  registerPlaybackVideo,
  syncPlaybackAudios,
  syncPlaybackVideos,
  onMediaAccessError,
  mediaReloadKeys,
}: ProgramPlaybackLayersProps) {
  return (
    <>
      {playbackLayers.map((layer) => (
        <VisualLayer
          key={layer.item.id+':'+(mediaReloadKeys?.[layer.item.id] ?? 0)}
          layer={layer}
          linkedAudioGroupIds={linkedAudioGroupIds}
          allowFrameCapture={allowFrameCapture}
          registerPlaybackVideo={registerPlaybackVideo}
          syncPlaybackVideos={syncPlaybackVideos}
          onMediaAccessError={onMediaAccessError}
        />
      ))}
      {audioPlaybackLayers.map((layer) => (
        <audio
          key={layer.item.id+':'+(mediaReloadKeys?.[layer.item.id] ?? 0)}
          ref={registerPlaybackAudio}
          className={styles.viewerAudioLayer}
          data-playback-audio-item-id={layer.item.id}
          data-playback-audio-muted={layer.item.audioMix?.muted ? 'true' : 'false'}
          data-playback-audio-track-id={layer.item.track}
          muted={Boolean(layer.item.audioMix?.muted)}
          onLoadedMetadata={syncPlaybackAudios}
          onError={() => onMediaAccessError?.(layer.item)}
          preload="auto"
          src={layer.url}
        />
      ))}
      {shouldShowEmptyState ? (
        <div className={styles.viewerEmpty}>
          <Film size={34} />
          <p>{copy.noPlayableClip}</p>
          <span>{copy.emptyBody}</span>
        </div>
      ) : null}
    </>
  );
}
