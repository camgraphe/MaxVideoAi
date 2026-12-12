'use client';

import Image from 'next/image';
import { useRef, useState } from 'react';
import { LoaderCircle, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { usePublicVideoControls } from '@/components/media/usePublicVideoControls';
import type { ModelKeyframeDemoViewModel } from '../_lib/model-page-keyframe-demo';
import type { CinematicAsset, CinematicPresentation } from '../_lib/model-page-cinematic-data';

/** Playback replaces the still inside its approved mask, without changing geometry. */
export function ModelCinematicFilm({ video, poster, title, ui, mask = 'create', keyframes, chapters, playLabel, unoptimizedPoster, posterSizes, hasAudio = true }: {
  video: string; poster: string; title: string; ui: CinematicPresentation['ui'];
  keyframes?: Pick<ModelKeyframeDemoViewModel, 'timeline' | 'copy' | 'recipe'>;
  chapters?: CinematicAsset['chapters'];
  mask?: 'create' | 'frame' | 'gallery';
  playLabel?: string;
  unoptimizedPoster?: boolean;
  posterSizes?: string;
  hasAudio?: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const controls = usePublicVideoControls(video, 'watch', 'auto', container);
  const [hasFrame, setHasFrame] = useState(false);
  const pendingSeek = useRef<number | null>(null);
  const pendingChapter = useRef<number | null>(null);
  function playChapter(seconds: number) {
    const node = controls.videoRef.current;
    if (!node) return;
    if (node.readyState < 1) pendingChapter.current = seconds;
    else node.currentTime = seconds;
    if (!controls.isPlaying) controls.togglePlayback();
  }
  function selectFrame(seconds: number) {
    const node = controls.videoRef.current;
    if (!node) return;
    controls.pause();
    if (node.readyState >= 1) {
      node.currentTime = Math.min(seconds, Math.max(0, node.duration - 1 / 24));
      if (node.readyState >= 2) setHasFrame(true);
    } else {
      pendingSeek.current = seconds;
      node.preload = 'metadata';
      node.load();
    }
  }
  const startLabel = controls.isMuted ? ui.play : playLabel ?? ui.play;
  const label = controls.isPlaying ? ui.pause : controls.terminalError ? ui.retry : startLabel;
  return <><div className="cinema-inline-film" ref={container}>
    <div className={`cinema-editorial-media cinema-editorial-media--${mask}`}>
      <video ref={controls.videoRef} src={video} preload="none" playsInline aria-label={title}
        {...controls.events} onLoadedMetadata={event => {
          controls.events.onLoadedMetadata(event);
          if (pendingChapter.current !== null) {
            event.currentTarget.currentTime = pendingChapter.current;
            pendingChapter.current = null;
          }
          if (pendingSeek.current !== null) {
            selectFrame(pendingSeek.current);
            pendingSeek.current = null;
          }
        }} onSeeked={() => { if (keyframes) setHasFrame(true); }} onPlaying={event => { controls.events.onPlaying(event); setHasFrame(true); }} />
      {!hasFrame || controls.terminalError ? <Image src={poster} alt={title} fill loading="lazy" unoptimized={unoptimizedPoster}
        sizes={posterSizes ?? (mask === 'gallery' ? '(min-width: 768px) 356px, 320px' : '(min-width: 1600px) 800px, (min-width: 768px) 52vw, 90vw')} /> : null}
    </div>
    <div className="cinema-inline-controls">
      {hasFrame && hasAudio ? <button type="button" className="cinema-media-control" onClick={controls.toggleMuted} aria-label={controls.isMuted ? ui.unmute : ui.mute} title={controls.isMuted ? ui.unmute : ui.mute}>
        {controls.isMuted ? <VolumeX size={17} aria-hidden="true" /> : <Volume2 size={17} aria-hidden="true" />}
      </button> : null}
      <button type="button" className={playLabel ? 'cinema-media-control cinema-media-control--labelled' : 'cinema-media-control'}
        onClick={controls.togglePlayback} aria-label={`${label} — ${title}`} title={label}>
        {controls.isLoading ? <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> : controls.isPlaying ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
        {playLabel ? <span>{label}</span> : null}
      </button>
    </div>
  </div>
    {chapters?.length ? <ol className="cinema-film-chapters" aria-label={title}>
      {chapters.map((chapter, index) => {
        const label = `${ui.play} — ${chapter.caption ?? chapter.timeLabel}`;
        const active = hasFrame && controls.currentTime >= chapter.seconds
          && (!chapters[index + 1] || controls.currentTime < chapters[index + 1].seconds);
        return <li key={chapter.seconds}>
          <button type="button" aria-label={label} title={label} aria-current={active ? 'step' : undefined}
            onClick={() => playChapter(chapter.seconds)}>
            <Image src={chapter.imageUrl} alt="" aria-hidden="true" width={360} height={202} unoptimized={unoptimizedPoster} loading="lazy" />
            <span><Play aria-hidden="true" size={11} />{chapter.timeLabel}</span>
          </button>
        </li>;
      })}
    </ol> : null}
    {keyframes ? <div className="cinema-film-anchors">
      <div className="cinema-film-anchors-heading"><strong>{keyframes.copy.imagesLabel}</strong><span>{keyframes.copy.timelineLabel} · 24 fps</span></div>
      <div className="cinema-film-ruler" aria-hidden="true">
        {keyframes.timeline.map(frame => <i key={frame.frameIndex} style={{ left: `${100 * frame.seconds / keyframes.recipe.durationSec}%` }} />)}
        <b style={{ left: `${Math.min(100, 100 * controls.currentTime / keyframes.recipe.durationSec)}%` }} />
      </div>
      <ol className="cinema-film-anchors-list">{keyframes.timeline.map((frame, index) => <li key={frame.frameIndex} id={`keyframe-example-frame-${frame.frameIndex}`}>
        <button type="button" onClick={() => selectFrame(frame.seconds)}
          aria-current={controls.currentTime + 1 / 24 >= frame.seconds && (index + 1 === keyframes.timeline.length || controls.currentTime + 1 / 24 < keyframes.timeline[index + 1].seconds) ? 'step' : undefined}>
          <Image src={frame.imageUrl} alt="" aria-hidden="true" width={240} height={135} sizes="(min-width: 800px) 180px, 120px" loading="lazy" />
          <strong>{frame.timeLabel}</strong><span>{frame.caption || `${keyframes.copy.frameLabel} ${frame.number}`}</span>
        </button>
      </li>)}</ol>
    </div> : null}
  </>;
}
