'use client';

import Image from 'next/image';
import { useCallback, useImperativeHandle, useRef, useState, type KeyboardEvent, type Ref } from 'react';
import { ReviewImage, type ReviewZoom } from './ReviewImage.client';
import { AudioLines, Film, ChevronLeft, ChevronRight, ExternalLink, ImageOff, Maximize, Pin, RefreshCw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { ReviewAudio, type AudioTransition, type Playback, type PlaybackControls } from './ReviewAudio.client';
import { useAccessibleModal } from '@/components/ui/useAccessibleModal';
import { captureCue, restoreCue, type ReviewCue } from '@/lib/admin/review-cue';
import { moderationOutputs, type ReviewMedia } from '@/lib/admin/moderation-media';
import type { ModerationSurface, ModerationVideo } from './moderation-types';

export type ReviewHandle = {
  capture: () => ReviewCue | undefined;
  pause: () => void;
};

type Props = {
  controlsRef?: Ref<ReviewHandle>;
  initialCue?: ReviewCue;
  single?: boolean;
  video: ModerationVideo;
  surface: ModerationSurface;
  items: ModerationVideo[];
  onSelect: (id: string) => void;
  onRefresh?: (id: string) => void;
  refreshing?: boolean;
};

function MediaPlayer({ media, label, zoom, refresh, refreshing, audioControls, startAt }: {
  startAt?: number;
  audioControls?: PlaybackControls;
  media?: ReviewMedia; label: string; zoom: ReviewZoom; refresh?: () => void; refreshing?: boolean;
}) {
  const [unreadable, setUnreadable] = useState(false);
  const markUnreadable = useCallback(() => setUnreadable(true), []);
  const retry = () => { setUnreadable(false); refresh?.(); };
  if (!media || unreadable) {
    return <div className="review-unavailable" role="status">
      <ImageOff size={25}/>
      <span>{unreadable ? 'Lecture impossible ou lien expiré.' : 'Aucun fichier disponible pour le moment.'}</span>
      {refresh ? <button type="button" disabled={refreshing} onClick={retry}><RefreshCw size={14}/>Actualiser l’accès</button> : null}
    </div>;
  }
  if (media.kind === 'image') {
    return <ReviewImage media={media} label={label} zoom={zoom} onError={markUnreadable}/>;
  }
  if (media.kind === 'audio') {
    return <ReviewAudio label={label} url={media.url} startAt={startAt} controls={audioControls} onError={markUnreadable}/>;
  }
  return <video controls playsInline preload="metadata" aria-label={label} src={media.url} poster={media.thumbUrl}
    onLoadedMetadata={event => restoreCue(event.currentTarget, startAt)}
    onError={markUnreadable}/>;
}

export function ReviewViewer({ video, surface, items, onSelect, onRefresh, refreshing, controlsRef, initialCue, single }: Props) {
  const [playback, setPlayback] = useState<Playback>('once');
  const [continuation, setContinuation] = useState<{ id: string; index: number; settings: AudioTransition } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [variant, setVariant] = useState<{ id: string; index: number } | null>(
    initialCue ? { id: video.id, index: initialCue.index } : null,
  );
  const focus = useRef({ x: .5, y: .5 });
  const [magnification, setMagnification] = useState<{ id: string; scale: number } | null>(null);
  const [reference, setReference] = useState<{ id: string; index: number } | null>(null);
  const { dialogRef, onDialogKeyDown } = useAccessibleModal({ enabled: expanded, onClose: () => setExpanded(false) });
  const position = items.findIndex(item => item.id === video.id);
  const outputs = moderationOutputs(video, surface);
  const index = variant?.id === video.id && outputs[variant.index] ? variant.index : 0;
  const media = outputs[index];
  useImperativeHandle(controlsRef, () => {
    const player = () => dialogRef.current?.querySelector<HTMLMediaElement>('audio,video');
    return { capture: () => captureCue(outputs, index, player()), pause: () => player()?.pause() };
  });
  const pinned = reference && items.find(item => item.id === reference.id);
  const first = pinned && reference && moderationOutputs(pinned, surface)[reference.index];
  const comparing = first?.kind === 'image' && media?.kind === 'image' && (reference?.id !== video.id || reference.index !== index);
  const zoomId = first && pinned ? pinned.id : video.id;
  const scale = magnification?.id === zoomId ? magnification.scale : 1;
  const setScale = (value: number) => {
    if (value <= 1) focus.current = { x: .5, y: .5 };
    setMagnification({ id: zoomId, scale: Math.max(1, Math.min(4, value)) });
  };
  const zoom = { scale, focus, setScale };
  const adjust = (delta: number) => {
    if (scale === 1) focus.current = { x: .5, y: .5 };
    setScale(scale + delta);
  };
  const audioControls = (): PlaybackControls => {
    const nextIndex = outputs.findIndex((entry, i) => i > index && entry.kind === 'audio');
    const next = nextIndex >= 0 ? video : items.slice(position + 1).find(item =>
      moderationOutputs(item, surface).some(entry => entry.kind === 'audio'));
    const output = nextIndex >= 0 ? nextIndex : next ? moderationOutputs(next, surface).findIndex(entry => entry.kind === 'audio') : -1;
    return {
      playback, setPlayback, consume: () => setContinuation(null), hasNext: Boolean(next),
      continuation: continuation?.id === video.id && continuation.index === index
        ? continuation.settings : undefined,
      nextTrack: settings => {
        if (!next || output === -1) return;
        setContinuation({ id: next.id, index: output, settings });
        setVariant({ id: next.id, index: output });
        onSelect(next.id);
      },
    };
  };
  const move = (offset: number) => {
    setContinuation(null);
    const next = items[position + offset];
    if (next) { setVariant(null); onSelect(next.id); }
  };
  const keydown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (expanded) onDialogKeyDown(event);
    if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return;
    if ((event.target as Element).closest('video, audio, input, select, textarea, [contenteditable=true]')) return;
    if (media?.kind === 'image' && ['+', '=', '-', '0'].includes(event.key)) {
      event.preventDefault();
      if (event.key === '0') setScale(1);
      else adjust(event.key === '-' ? -.5 : .5);
      return;
    }
    if (!single && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      move(event.key === 'ArrowLeft' ? -1 : 1);
    }
  };
  return <div className="review-viewer" data-media={media?.kind ?? surface} data-expanded={expanded || undefined} ref={dialogRef} tabIndex={0}
    role={expanded ? 'dialog' : 'region'} aria-modal={expanded || undefined} aria-label="Lecteur de modération" onKeyDown={keydown}>
    <div className="review-bar">
      {!single && <><button type="button" title="Précédente (←)" aria-label="Création précédente" disabled={position <= 0} onClick={() => move(-1)}><ChevronLeft size={17}/></button>
      <span aria-live="polite">{position + 1} / {items.length}</span>
      <button type="button" title="Suivante (→)" aria-label="Création suivante" disabled={position + 1 >= items.length} onClick={() => move(1)}><ChevronRight size={17}/></button></>}
      <strong title={video.engineLabel}>{video.engineLabel}</strong>
      {media?.kind === 'image' ? <>
        <button type="button" title="Réduire (−)" aria-keyshortcuts="-" aria-label="Réduire" disabled={scale <= 1} onClick={() => adjust(-.5)}><ZoomOut size={15}/></button>
        <button type="button" title="Ajuster à la fenêtre (0)" aria-keyshortcuts="0" onClick={() => setScale(1)}>{scale * 100} %</button>
        <button type="button" title="Agrandir (+)" aria-keyshortcuts="+" aria-label="Agrandir" disabled={scale >= 4} onClick={() => adjust(.5)}><ZoomIn size={15}/></button>
        {(!single || outputs.filter(item => item.kind === 'image').length > 1) && <button type="button" aria-pressed={Boolean(first)} title={first ? 'Arrêter la comparaison' : 'Épingler cette image pour comparer'}
          aria-label={first ? 'Arrêter la comparaison' : 'Épingler cette image pour comparer'}
          onClick={() => setReference(first ? null : { id: video.id, index })}>
          <Pin size={15}/><span>{first ? 'Détacher' : 'Comparer'}</span>
        </button>}
      </> : null}
      {media && !media.thumbnailOnly ? <a href={media.url} target="_blank" rel="noreferrer" title="Ouvrir l’original" aria-label="Ouvrir l’original"><ExternalLink size={15}/></a> : null}
      <button type="button" data-modal-initial-focus="true" aria-label={expanded ? 'Fermer le grand aperçu' : 'Grand aperçu'}
        title={expanded ? 'Fermer (Échap)' : 'Grand aperçu'} onClick={() => setExpanded(!expanded)}>
        {expanded ? <X size={18}/> : <Maximize size={16}/>}
      </button>
    </div>
    <div className="review-stage" data-compare={comparing || undefined}>
      {/* Key each panel by the creation and variant, independently of its role.
          Pinning and unpinning must preserve the already decoded image. */}
      {comparing && pinned ? <section key={`${pinned.id}:${reference?.index}`}>
        <MediaPlayer key={first.url} media={first} label={pinned.engineLabel} zoom={zoom}
          refresh={onRefresh ? () => onRefresh(pinned.id) : undefined} refreshing={refreshing}/>
        <span className="review-caption">A · {pinned.engineLabel} · {(reference?.index ?? 0) + 1}</span>
      </section> : null}
      <section key={`${video.id}:${index}`}>
        <MediaPlayer key={media?.url} media={media} label={video.engineLabel} zoom={zoom}
          startAt={initialCue?.index === index && initialCue.kind === media?.kind ? initialCue.seconds : undefined}
          audioControls={media?.kind === 'audio' ? audioControls() : undefined}
          refresh={onRefresh ? () => onRefresh(video.id) : undefined} refreshing={refreshing}/>
        {comparing ? <span className="review-caption">B · {video.engineLabel} · {index + 1}</span> : first && media?.kind === 'image' ?
          <span className="review-caption">Choisis une autre image ou variante à comparer</span> : null}
      </section>
    </div>
    {outputs.length > 1 ? <div className="review-variants" role="group" aria-label="Variantes de cette création">
      {outputs.map((output, i) => <button key={i} type="button" aria-pressed={i === index} title={({video:'Vidéo',audio:'Piste audio',image:'Image'})[output.kind]+' · '+(i+1)}
        onClick={() => { setContinuation(null); setVariant({ id: video.id, index: i }); }} aria-label={`Variante ${i + 1} sur ${outputs.length}`}>
        {output.kind === 'image' ? <Image alt="" width={54} height={36} unoptimized src={output.thumbUrl ?? output.previewUrl ?? output.url} /> : null}
        {output.kind === 'video' && <><Film size={14}/>Vidéo</>}
        {output.kind === 'audio' && <><AudioLines size={14}/>Audio</>}
        <span>{i + 1}</span>
      </button>)}
    </div> : null}
    {expanded ? <p className="review-full-prompt">{video.prompt || 'Sans description'}</p> : null}
  </div>;
}
