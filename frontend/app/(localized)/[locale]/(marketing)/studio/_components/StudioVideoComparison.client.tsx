'use client';

import { ideaCopy, type IdeaLocale } from '@/lib/studio/conversation-ideas';

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Captions, ChevronsLeftRight, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import css from './studio-video-comparison.module.css';

const initialSplit = 48;
const file = '/assets/studio/directing/studio-modify-comparison.mp4';

export function StudioVideoComparison({ locale }: { locale: IdeaLocale }) {
  const t = ideaCopy(locale);
  const captionsLabel = t('English captions', 'Sous-titres français', 'Subtítulos en español');
  const film = useRef<HTMLVideoElement>(null);
  const surface = useRef<HTMLCanvasElement>(null);
  const [split, setSplit] = useState(initialSplit);
  const position = useRef(initialSplit);
  const [active, setActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ended, setEnded] = useState(false);
  const [muted, setMuted] = useState(false);
  const [captions, setCaptions] = useState(false);
  const [line, setLine] = useState('');
  const [progress, setProgress] = useState(0);

  // The upper and lower halves contain matching frames of the source and the
  // Modify result. Sampling one decoded frame keeps both sides in sync even
  // when playback stalls, skips frames or is paused while dragging.
  const draw = useCallback(() => {
    const video = film.current;
    const canvas = surface.current;
    if (!video || !canvas || video.readyState < 2) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { width, height } = canvas;
    const x = Math.round(position.current * width / 100);
    if (x > 0) ctx.drawImage(video, 0, 0, x, height, 0, 0, x, height);
    if (x < width) ctx.drawImage(video, x, height, width-x, height, x, 0, width-x, height);
  }, []);

  useEffect(() => {
    if (!active) return;
    const video = film.current;
    if (!video) return;
    let frame: number;
    const native = typeof video.requestVideoFrameCallback === 'function';
    function tick() {
      if (!video || video.paused) return;
      draw();
      frame = native ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
    }
    tick();
    return () => {
      if (native) video.cancelVideoFrameCallback(frame);
      else cancelAnimationFrame(frame);
    };
  }, [active, draw]);

  useEffect(() => {
    const video = film.current;
    if (!video) return;
    const pauseOnLeave = () => { if (document.hidden) video.pause(); };
    const observer = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) video.pause(); });
    if (surface.current) observer.observe(surface.current);
    document.addEventListener('visibilitychange', pauseOnLeave);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', pauseOnLeave);
      video.pause();
    };
  }, []);

  // The actual video is offscreen. Draw captions on the comparison, not on
  // either half of the source frame, using the single original voice track.
  useEffect(() => {
    const track = film.current?.textTracks?.[0];
    if (!track) return;
    const sync = () => setLine((track.activeCues?.[0] as VTTCue | undefined)?.text ?? '');
    track.mode = captions ? 'hidden' : 'disabled';
    if (!captions) return;
    sync();
    track.addEventListener('cuechange', sync);
    return () => track.removeEventListener('cuechange', sync);
  }, [captions]);

  function changeSplit(next: number) {
    position.current = next;
    setSplit(next);
    draw();
  }

  function toggle() {
    const video = film.current;
    if (!video) return;
    if (!video.paused) { video.pause(); return; }
    if (video.error) video.load();
    setLoading(true);
    setFailed(false);
    if (video.ended) video.currentTime = 0;
    void video.play().catch(error => {
      setLoading(false);
      if (error.name !== 'AbortError') setFailed(true);
    });
  }

  return <figure className={css.compare} aria-label={t('Original and modified video', 'Vidéo originale et version modifiée', 'Video original y versión modificada')}>
    <div className={css.stage} style={{'--split': split + '%'} as CSSProperties}>
      <div className={css.poster} aria-hidden="true" />
      <video ref={film} src={file} preload="none" playsInline muted={muted} aria-hidden="true"
        onLoadedData={draw} onSeeked={draw}
        onPlaying={() => {setActive(true); setLoading(false); setEnded(false);}}
        onTimeUpdate={e => {
          const video = e.currentTarget;
          if (video.duration) setProgress(video.currentTime/video.duration);
        }}
        onPause={() => {draw(); setActive(false); setLoading(false);}}
        onEnded={() => {draw(); setEnded(true);}}
        onError={() => {setFailed(true); setActive(false); setLoading(false);}}
      >
        <track kind="captions" label={t('English','Français','Español')} srcLang={locale} src={`/assets/studio/directing/studio-modify.${locale}.vtt`}/>
      </video>
      <canvas ref={surface} width={1152} height={648} aria-hidden="true" />
      <input className={css.slider} type="range" min={0} max={100} step={1} value={split}
        onChange={event => changeSplit(event.currentTarget.valueAsNumber)}
        aria-label={t('Compare original and modified video', 'Comparer l’original à la vidéo modifiée', 'Comparar el video original y el modificado')}
        aria-valuetext={`${split}% original, ${100-split}% ${t('modified','modifié','modificado')}`}
      />
      <span className={css.divider} hidden={split===0 || split===100} aria-hidden="true"><ChevronsLeftRight size={22} strokeWidth={1.8}/></span>
      <button type="button" className={css.before} aria-pressed={split===100} onClick={() => changeSplit(split===100 ? initialSplit : 100)}>Original</button>
      <button type="button" className={css.after} aria-pressed={split===0} onClick={() => changeSplit(split===0 ? initialSplit : 0)}>{t('Modified','Modifié','Modificado')}</button>
      {captions && line && <span className={css.caption}>{line}</span>}
      <span className={css.progress} aria-hidden="true" style={{ transform: `scaleX(${progress})` }} />
    </div>
    <figcaption className={css.controls}>
      <button type="button" onClick={toggle} aria-busy={loading}>
        {active ? <Pause size={14} fill="currentColor"/> : ended ? <RotateCcw size={15}/> : <Play size={14} fill="currentColor"/>}
        {loading ? t('Loading…','Chargement…','Cargando…') : failed ? t('Try again','Réessayer','Reintentar') :
          active ? t('Pause','Pause','Pausa') : ended ? t('Replay','Revoir','Repetir') :
          progress > 0 ? t('Resume','Reprendre','Reanudar') : t('Play both','Voir les deux','Ver ambos')}
      </button>
      <button type="button" className={css.option} onClick={() => setMuted(!muted)}
        aria-label={muted ? t('Unmute original audio','Activer le son original','Activar sonido original') : t('Mute original audio','Couper le son original','Silenciar audio original')}
        title={muted ? t('Unmute','Activer le son','Activar sonido') : t('Mute','Couper le son','Silenciar')}>
        {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
      </button>
      <button type="button" className={css.option} onClick={() => setCaptions(!captions)}
        aria-label={captionsLabel} aria-pressed={captions} title={captionsLabel}><Captions size={18}/></button>
      <span>{failed ? t('Drag to compare the stills','Comparez les images','Compara las imágenes') : t('Drag to compare','Faites glisser pour comparer','Desliza para comparar')}</span>
    </figcaption>
  </figure>;
}
