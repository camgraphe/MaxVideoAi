'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ChevronsLeftRight, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { ExtensionControls, type Extension } from './ExtensionControls';
import { StoryPoster } from './StoryPoster';
import { words, type Language } from './locale';

type SceneProps = Language & {
  clip: string; poster: string; alt: string; layout?: 'stacked' | 'side';
  edited?: { src: string; alt: string }; extension?: Extension; startMuted?: boolean; children?: ReactNode;
};

// Both sides of a comparison share one encoded frame and one clock, including on seek.
export function ScenePlayer({ locale, clip, poster, alt, layout, edited, extension, startMuted = true, children }: SceneProps) {
  const t = words(locale);
  const video = useRef<HTMLVideoElement>(null);
  const pendingSeek = useRef<number | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  // The driver is right of center in the widescreen gallery shot.
  const [split, setSplit] = useState(layout === 'side' ? 60 : 50);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  const [muted, setMuted] = useState(startMuted);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const draw = useCallback(() => {
    const source = video.current;
    const target = canvas.current;
    if (!source || !target || source.readyState < 2) return;
    const ctx = target.getContext('2d', { alpha: false });
    if (!ctx) return;
    const w = source.videoWidth / (layout === 'side' ? 2 : 1);
    const h = source.videoHeight / (layout === 'stacked' ? 2 : 1);
    const x = layout === 'side' ? w : 0;
    const y = layout === 'stacked' ? h : 0;
    const cut = Math.round(w * split / 100);
    if (target.width !== w || target.height !== h) { target.width = w; target.height = h; }
    if (cut) ctx.drawImage(source, 0, 0, cut, h, 0, 0, cut, h);
    if (cut < w) ctx.drawImage(source, x + cut, y, w - cut, h, cut, 0, w - cut, h);
  }, [layout, split]);

  useEffect(() => {
    const source = video.current;
    if (!layout || !source) return;
    draw();
    if (!playing) return;
    let id = 0;
    const frames = typeof source.requestVideoFrameCallback === 'function';
    function paint() {
      draw();
      id = frames ? source!.requestVideoFrameCallback(paint) : requestAnimationFrame(paint);
    }
    paint();
    return () => { if (frames) source.cancelVideoFrameCallback(id); else cancelAnimationFrame(id); };
  }, [draw, playing, layout]);

  useEffect(() => {
    const source = video.current;
    if (!extension || !source || !playing || typeof source.requestVideoFrameCallback !== 'function') return;
    // timeupdate alone can lag several frames behind the visible cut.
    const follow = () => {
      setTime(source.currentTime);
      frame = source.requestVideoFrameCallback(follow);
    };
    let frame = source.requestVideoFrameCallback(follow);
    return () => source.cancelVideoFrameCallback(frame);
  }, [extension, playing]);

  useEffect(() => {
    const source = video.current;
    if (!source) return;
    const observer = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) source.pause(); });
    const pauseOnHide = () => { if (document.hidden) source.pause(); };
    observer.observe(source.parentElement!);
    document.addEventListener('visibilitychange', pauseOnHide);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', pauseOnHide);
      source.pause();
    };
  }, []);

  function toggle() {
    const source = video.current;
    if (!source) return;
    if (!source.paused) { source.pause(); return; }
    if (error) { setError(false); source.load(); }
    void source.play().catch(e => { if (e.name !== 'AbortError') setError(true); });
  }

  function seekExtension(seconds: number, play: boolean) {
    const source = video.current;
    if (!source) return;
    if (error) { setError(false); source.load(); }
    if (source.readyState === 0) pendingSeek.current = seconds;
    else source.currentTime = seconds;
    if (source.paused && (play || source.readyState === 0)) {
      void source.play().catch(e => { if (e.name !== 'AbortError') setError(true); });
    }
    setTime(seconds);
  }

  const original = t('Original', 'Original', 'Original');
  const result = t('Edited', 'Après', 'Editado');
  const label = playing ? t('Pause', 'Pause', 'Pausar') : error ? t('Retry', 'Réessayer', 'Reintentar') : t('Play', 'Lire', 'Reproducir');
  const audio = muted ? t('Unmute', 'Activer le son', 'Activar audio') : t('Mute', 'Couper le son', 'Silenciar');
  return (
    <>
      <div className="mv-scene" data-playing={playing || undefined} style={{ '--cut': split + '%' } as CSSProperties}>
        {!ready && <StoryPoster src={poster} alt={alt} />}
        {!ready && edited && <img className="mv-edited" loading="lazy" fetchPriority="low" src={edited.src} alt={edited.alt} />}
        <video ref={video} src={clip} preload="none" playsInline muted={muted} aria-label={alt}
          hidden={!!layout || !ready}
          onPlaying={() => { draw(); setReady(true); setPlaying(true); }}
          onLoadedMetadata={event => {
            setDuration(event.currentTarget.duration);
            if (pendingSeek.current !== null) {
              event.currentTarget.currentTime = pendingSeek.current;
              pendingSeek.current = null;
            }
          }}
          onSeeked={event => { draw(); if (!layout && event.currentTarget.readyState >= 2) setReady(true); }} onPause={() => setPlaying(false)}
          onTimeUpdate={event => setTime(event.currentTarget.currentTime)}
          onError={() => { setError(true); setReady(false); setPlaying(false); }} />
        {layout && <>
          <canvas aria-hidden ref={canvas} hidden={!ready} />
          <div className="mv-wipe">
            <span aria-hidden={split < 20}>{original}</span><span aria-hidden={split > 80}>{result}</span>
            <i><ChevronsLeftRight size={26} /></i>
            <input type="range" min="0" max="100" value={split} aria-label={t('Compare before and after', 'Comparer avant et après', 'Comparar antes y después')}
              aria-valuetext={`${split}% ${original}, ${100 - split}% ${result}`} onChange={event => setSplit(event.target.valueAsNumber)} />
          </div>
        </>}
        {extension && (
          <span className="mv-join" data-extended={time >= extension.join}>
            {time >= extension.join
              ? `${t('Extended', 'Suite', 'Extensión')} · +${extension.added} s`
              : t('Edited clip', 'Plan modifié', 'Clip editado')}
          </span>
        )}
        {!ready && !error && !layout && <button className="mv-bigplay" onClick={toggle} type="button" aria-label={label + ' ' + alt}><Play fill="currentColor" /></button>}
        {children}
        {!extension && <div className="mv-controls">
          <button type="button" onClick={toggle} aria-label={label + ' ' + alt}>
            {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
            {error && label}
          </button>
          <span>0:{Math.floor(time).toString().padStart(2, '0')}</span>
          <input type="range" disabled={!duration} min={0} step={0.05} max={duration || 1} value={time}
            aria-label={t('Seek', 'Avancer dans la vidéo', 'Avanzar en el video')} onChange={e => {
              if (video.current) { video.current.currentTime = e.target.valueAsNumber; setTime(e.target.valueAsNumber); }
            }} />
          <button type="button" onClick={() => setMuted(!muted)} aria-label={audio} title={audio}>
            {muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
          </button>
        </div>}
      </div>
      {extension && <ExtensionControls locale={locale} extension={extension} time={time}
        label={label + ' ' + alt} audio={audio} muted={muted} playing={playing}
        toggle={toggle} toggleMute={() => setMuted(!muted)} seek={seekExtension} />}
    </>
  );
}
