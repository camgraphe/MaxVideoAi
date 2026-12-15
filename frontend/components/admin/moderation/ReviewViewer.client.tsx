'use client';

import Image from 'next/image';
import { useState, type KeyboardEvent, type UIEvent } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, ImageOff, Maximize, Pin, RefreshCw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { ReviewAudio, type AudioTransition, type Playback, type PlaybackControls } from './ReviewAudio.client';
import { useAccessibleModal } from '@/components/ui/useAccessibleModal';
import { moderationOutputs, type ReviewMedia } from '@/lib/admin/moderation-media';
import type { ModerationSurface, ModerationVideo } from './moderation-types';

type Props = {
  video: ModerationVideo;
  surface: ModerationSurface;
  items: ModerationVideo[];
  onSelect: (id: string) => void;
  onRefresh?: (id: string) => void;
  refreshing?: boolean;
};

function syncImageScroll(event: UIEvent<HTMLDivElement>) {
  const source = event.currentTarget;
  const container = source.closest('.review-stage[data-compare]');
  if (!container) return;
  for (const target of container.querySelectorAll<HTMLDivElement>('.review-image')) {
    if (source === target) continue;
    const left = source.scrollLeft / Math.max(1, source.scrollWidth - source.clientWidth) * (target.scrollWidth - target.clientWidth);
    const top = source.scrollTop / Math.max(1, source.scrollHeight - source.clientHeight) * (target.scrollHeight - target.clientHeight);
    if (Math.abs(target.scrollLeft - left) > 1 || Math.abs(target.scrollTop - top) > 1) target.scrollTo(left, top);
  }
}

function MediaPlayer({ media, label, zoom, refresh, refreshing, audioControls }: {
  audioControls?: PlaybackControls;
  media?: ReviewMedia; label: string; zoom: number; refresh?: () => void; refreshing?: boolean;
}) {
  const [unreadable, setUnreadable] = useState(false);
  const [original, setOriginal] = useState(false);
  const [size, setSize] = useState('');
  const retry = () => { setUnreadable(false); refresh?.(); };
  if (!media || unreadable) {
    return <div className="review-unavailable" role="status">
      <ImageOff size={25}/>
      <span>{unreadable ? 'Lecture impossible ou lien expiré.' : 'Aucun fichier disponible pour le moment.'}</span>
      {refresh ? <button type="button" disabled={refreshing} onClick={retry}><RefreshCw size={14}/>Actualiser l’accès</button> : null}
    </div>;
  }
  if (media.kind === 'image') {
    const preview = !original && zoom === 1 && media.previewUrl && media.previewUrl !== media.url;
    return <div className="review-image" onScroll={syncImageScroll}>
      <div className="review-zoom-area" style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }}>
        <Image src={preview ? media.previewUrl! : media.url} alt={label} fill unoptimized priority draggable={false}
          className="object-contain" onError={() => preview ? setOriginal(true) : setUnreadable(true)}
          onLoad={event => {
            const image = event.currentTarget;
            const w = media.width ?? (!preview ? image.naturalWidth : null);
            const h = media.height ?? (!preview ? image.naturalHeight : null);
            setSize(w && h ? `${w} × ${h}` : '');
          }}/>
      </div>
      {size || media.thumbnailOnly ? <small>{media.thumbnailOnly ? 'Miniature seule' : size}</small> : null}
    </div>;
  }
  if (media.kind === 'audio') {
    return <ReviewAudio label={label} url={media.url} controls={audioControls} onError={() => setUnreadable(true)}/>;
  }
  return <video controls playsInline preload="metadata" aria-label={label} src={media.url} poster={media.thumbUrl}
    onError={() => setUnreadable(true)}/>;
}

export function ReviewViewer({ video, surface, items, onSelect, onRefresh, refreshing }: Props) {
  const [playback, setPlayback] = useState<Playback>('once');
  const [continuation, setContinuation] = useState<{ id: string; index: number; settings: AudioTransition } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [variant, setVariant] = useState<{ id: string; index: number } | null>(null);
  const [scale, setScale] = useState(1);
  const [reference, setReference] = useState<{ id: string; index: number } | null>(null);
  const { dialogRef, onDialogKeyDown } = useAccessibleModal({ enabled: expanded, onClose: () => setExpanded(false) });
  const position = items.findIndex(item => item.id === video.id);
  const outputs = moderationOutputs(video, surface);
  const index = variant?.id === video.id && outputs[variant.index] ? variant.index : 0;
  const media = outputs[index];
  const pinned = reference && items.find(item => item.id === reference.id);
  const first = pinned && reference && moderationOutputs(pinned, surface)[reference.index];
  const comparing = first?.kind === 'image' && media?.kind === 'image' && (reference?.id !== video.id || reference.index !== index);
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
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      move(event.key === 'ArrowLeft' ? -1 : 1);
    }
  };
  return <div className="review-viewer" data-media={media?.kind ?? surface} data-expanded={expanded || undefined} ref={dialogRef} tabIndex={0}
    role={expanded ? 'dialog' : 'region'} aria-modal={expanded || undefined} aria-label="Lecteur de modération" onKeyDown={keydown}>
    <div className="review-bar">
      <button type="button" title="Précédente (←)" aria-label="Création précédente" disabled={position <= 0} onClick={() => move(-1)}><ChevronLeft size={17}/></button>
      <span aria-live="polite">{position + 1} / {items.length}</span>
      <button type="button" title="Suivante (→)" aria-label="Création suivante" disabled={position + 1 >= items.length} onClick={() => move(1)}><ChevronRight size={17}/></button>
      <strong title={video.engineLabel}>{video.engineLabel}</strong>
      {media?.kind === 'image' ? <>
        <button type="button" title="Réduire" aria-label="Réduire" disabled={scale <= 1} onClick={() => setScale(Math.max(1, scale - .5))}><ZoomOut size={15}/></button>
        <button type="button" title="Ajuster à la fenêtre" onClick={() => setScale(1)}>{scale * 100} %</button>
        <button type="button" title="Agrandir" aria-label="Agrandir" disabled={scale >= 4} onClick={() => setScale(scale + .5)}><ZoomIn size={15}/></button>
        <button type="button" aria-pressed={Boolean(first)} title={first ? 'Arrêter la comparaison' : 'Épingler cette image pour comparer'}
          aria-label={first ? 'Arrêter la comparaison' : 'Épingler cette image pour comparer'}
          onClick={() => setReference(first ? null : { id: video.id, index })}>
          <Pin size={15}/><span>{first ? 'Détacher' : 'Comparer'}</span>
        </button>
      </> : null}
      {media && !media.thumbnailOnly ? <a href={media.url} target="_blank" rel="noreferrer" title="Ouvrir l’original" aria-label="Ouvrir l’original"><ExternalLink size={15}/></a> : null}
      <button type="button" data-modal-initial-focus="true" aria-label={expanded ? 'Fermer le grand aperçu' : 'Grand aperçu'}
        title={expanded ? 'Fermer (Échap)' : 'Grand aperçu'} onClick={() => setExpanded(!expanded)}>
        {expanded ? <X size={18}/> : <Maximize size={16}/>}
      </button>
    </div>
    <div className="review-stage" data-compare={comparing || undefined}>
      {comparing && pinned ? <section>
        <MediaPlayer key={first.url} media={first} label={pinned.engineLabel} zoom={scale}
          refresh={onRefresh ? () => onRefresh(pinned.id) : undefined} refreshing={refreshing}/>
        <span className="review-caption">A · {pinned.engineLabel} · {(reference?.index ?? 0) + 1}</span>
      </section> : null}
      <section>
        <MediaPlayer key={`${video.id}:${index}:${media?.url}`} media={media} label={video.engineLabel} zoom={scale}
          audioControls={media?.kind === 'audio' ? audioControls() : undefined}
          refresh={onRefresh ? () => onRefresh(video.id) : undefined} refreshing={refreshing}/>
        {comparing ? <span className="review-caption">B · {video.engineLabel} · {index + 1}</span> : first && media?.kind === 'image' ?
          <span className="review-caption">Choisis une autre image ou variante à comparer</span> : null}
      </section>
    </div>
    {outputs.length > 1 ? <div className="review-variants" role="group" aria-label="Variantes de cette création">
      {outputs.map((output, i) => <button key={i} type="button" aria-pressed={i === index}
        onClick={() => { setContinuation(null); setVariant({ id: video.id, index: i }); }} aria-label={`Variante ${i + 1} sur ${outputs.length}`}>
        {output.kind === 'image' ? <Image alt="" width={54} height={36} unoptimized src={output.thumbUrl ?? output.previewUrl ?? output.url} /> : null}
        {i + 1}
      </button>)}
    </div> : null}
    {expanded ? <p className="review-full-prompt">{video.prompt || 'Sans description'}</p> : null}
  </div>;
}
